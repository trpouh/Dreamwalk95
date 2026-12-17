import { noiseBuffer, reverbIR } from './synth';
import { PRESETS } from './presets';
import type { Settings } from '../core/settings';

/**
 * Audio engine: owns the AudioContext, the mix buses, a shared reverb and
 * the currently playing soundtrack piece.
 *
 *   piece voices ─┬─ piece.dry ─ fade ─► musicBus ─┐
 *                 └─ piece.wet ─ fade ─► musicWet ─┤─► reverb ─┐
 *   sfx voices ───┬─ sfxBus ───────────────────────┤           │
 *                 └─ sfxWet ───────────────────────┘           ▼
 *                                         master ◄── limiter ◄─┘
 *
 * Music and SFX volume scale both the dry bus and that bus's reverb send, so
 * the settings sliders behave as expected. Each piece gets its own pair of
 * fade gains (a `Channel`), which is how scene changes crossfade.
 */

/** A piece's private output: route dry and reverb-send signals here. */
export class Channel {
  readonly dry: GainNode;
  readonly wet: GainNode;
  constructor(private ctx: AudioContext, musicBus: AudioNode, musicWet: AudioNode) {
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.dry.gain.value = this.wet.gain.value = 0;
    this.dry.connect(musicBus);
    this.wet.connect(musicWet);
  }
  fade(to: number, seconds: number): void {
    const now = this.ctx.currentTime;
    for (const g of [this.dry, this.wet]) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(to, now + seconds);
    }
  }
  disconnect(): void { this.dry.disconnect(); this.wet.disconnect(); }
}

/** A running soundtrack. Created by a preset factory, see presets/index.ts. */
export interface Piece {
  /** Output level, to match loudness between pieces (default 1). */
  readonly level?: number;
  start(): void;
  /** Stop scheduling; release everything after `seconds` (the fade-out time). */
  stop(seconds: number): void;
  /** Scene events, e.g. 'key' for Cloud Keys key presses. */
  trigger?(event: string, data?: Record<string, number>): void;
}

export type PresetFactory = (engine: AudioEngine, out: Channel) => Piece;

const CROSSFADE = 3;

export class AudioEngine {
  ctx: AudioContext | null = null;
  musicBus!: GainNode;
  musicWet!: GainNode;
  sfxBus!: GainNode;
  sfxWet!: GainNode;
  private master!: GainNode;
  /** Shared buffers, generated once. */
  white!: AudioBuffer;
  brown!: AudioBuffer;
  vinyl!: AudioBuffer;

  private current: { id: string; piece: Piece; ch: Channel } | null = null;
  private wanted: string | null = null;
  private muted = false;
  private tone!: BiquadFilterNode;
  private muffled = false;
  /** When false, scene events (e.g. the glass hand's notes) are ignored: menu previews. */
  events = true;
  private vol: Pick<Settings, 'master' | 'music' | 'sfx'> = { master: 0.8, music: 0.8, sfx: 0.8 };
  /** Called whenever a piece announces a (new) track title. */
  onNowPlaying: (title: string) => void = () => {};

  get isMuted(): boolean { return this.muted; }
  get running(): boolean { return this.ctx?.state === 'running'; }

  /** Must be called from a user gesture (browser autoplay policy). */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;

    this.master = ctx.createGain();
    // gentle limiter so overlapping crossfades / key mashing never clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.25;
    // open by default; closes while the player's head is under water
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 20000;
    limiter.connect(this.tone).connect(this.master).connect(ctx.destination);

    const reverb = ctx.createConvolver();
    reverb.buffer = reverbIR(ctx, 5.5, 2.6, 0.55);
    reverb.connect(limiter);

    this.musicBus = ctx.createGain();
    this.musicWet = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.sfxWet = ctx.createGain();
    this.musicBus.connect(limiter);
    this.sfxBus.connect(limiter);
    this.musicWet.connect(reverb);
    this.sfxWet.connect(reverb);

    this.white = noiseBuffer(ctx, 4, 'white');
    this.brown = noiseBuffer(ctx, 4, 'brown');
    this.vinyl = noiseBuffer(ctx, 6, 'vinyl');

    this.applyVolumes(0);
    if (this.wanted) this.play(this.wanted, true);
  }

  setVolumes(s: Pick<Settings, 'master' | 'music' | 'sfx'>): void {
    this.vol = { master: s.master, music: s.music, sfx: s.sfx };
    this.applyVolumes(0.05);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyVolumes(0.1);
    return this.muted;
  }

  /** Dulls everything, as if heard under water. */
  setMuffled(on: boolean): void {
    if (!this.ctx || on === this.muffled) return;
    this.muffled = on;
    this.tone.frequency.setTargetAtTime(on ? 520 : 20000, this.ctx.currentTime, on ? 0.06 : 0.12);
  }

  private applyVolumes(tc: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const set = (g: GainNode, v: number) => (tc > 0 ? g.gain.setTargetAtTime(v, now, tc) : (g.gain.value = v));
    // squared sliders feel more even to the ear than linear gain
    set(this.master, this.muted ? 0 : this.vol.master ** 2);
    set(this.musicBus, this.vol.music ** 2);
    set(this.musicWet, this.vol.music ** 2);
    set(this.sfxBus, this.vol.sfx ** 2);
    set(this.sfxWet, this.vol.sfx ** 2);
  }

  /** Crossfades to the preset `id` (no-op if it is already playing). */
  play(id: string, force = false): void {
    this.wanted = id;
    if (!this.ctx) return; // will start once start() is called
    if (!force && this.current?.id === id) return;
    const factory = PRESETS[id];
    if (!factory) { console.warn(`unknown soundtrack preset "${id}"`); return; }
    const old = this.current;
    if (old) {
      old.piece.stop(CROSSFADE);
      old.ch.fade(0, CROSSFADE);
      window.setTimeout(() => old.ch.disconnect(), (CROSSFADE + 0.5) * 1000);
    }
    const ch = new Channel(this.ctx, this.musicBus, this.musicWet);
    const piece = factory(this, ch);
    piece.start();
    ch.fade(piece.level ?? 1, old ? CROSSFADE : 1.5);
    this.current = { id, piece, ch };
  }

  /** Forwards a scene event to the current piece. */
  trigger(event: string, data?: Record<string, number>): void {
    if (this.events && this.ctx?.state === 'running') this.current?.piece.trigger?.(event, data);
  }

  /** Short UI blip (menu clicks). */
  blip(high = false): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(high ? 1320 : 880, t);
    o.frequency.exponentialRampToValueAtTime(high ? 1760 : 660, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.1);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }
}
