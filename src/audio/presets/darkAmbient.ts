import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { bell, mtof, padChord, lfo, loopSource, noiseBurst, VoiceLimiter } from '../synth';
import { voice, chordTones, pick, rand, type Chord } from '../theory';
import { darkTitle } from '../titles';
import { SONG, BEAT, semiHz, fold } from './carillonSong';

/**
 * Dark ambient for the graveyard. Free-time (no grid): everything is driven
 * by randomised timers, so nothing ever lines up into an audible loop.
 *
 *  - drone: a D pedal of detuned saws + sine sub through a resonant low-pass
 *    whose cutoff drifts on a very slow LFO (persistent nodes);
 *  - harmony: soft triangle/sine pads moving between minor and diminished
 *    chords every 14–26 s, with long attacks and releases;
 *  - distant bells: occasional inharmonic bell strikes on chord tones;
 *  - wind (brown + white noise through wandering band-passes with gust
 *    envelopes), owl hoots and crow caws, and creaking wood — the original
 *    graveyard ambience, now part of this preset;
 *  - every few minutes the far-off carillon plays its tune ("Sons de
 *    Carrilhões" in minor) while pads and bells duck out of its way.
 */

const D = 50; // D3: tonic
const C = (root: number, q: Chord['q']): Chord => ({ root, q });
/** Possible chords and where each may move next (index lists). */
const CHORDS: Chord[] = [C(0, 'min'), C(5, 'min'), C(8, 'maj7'), C(2, 'dim'), C(11, 'dim7'), C(3, 'min'), C(0, 'm7b5'), C(7, 'min')];
const MOVES: number[][] = [[1, 2, 3, 5, 7], [0, 4, 6], [0, 1, 3], [0, 4], [0], [0, 2], [1, 4], [0, 1, 2]];

class DarkPiece extends PieceBase {
  private chordIdx = 0;
  private voicing: number[] | undefined;
  private padIn: BiquadFilterNode;
  private padDuck: GainNode;
  private bellIn: GainNode;
  private echo: DelayNode;
  private tone: BiquadFilterNode;
  private limiter: VoiceLimiter;
  private wild: Nature;
  private carillonPlaying = false;
  private bar = 0;
  private nextBarT = 0;
  private carBells!: GainNode;
  private carPad!: GainNode;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const ctx = this.ctx;
    this.limiter = new VoiceLimiter(ctx, 14);

    this.tone = this.filter('lowpass', 5000, 0.5);
    this.tone.connect(ch.dry);
    this.tone.connect(this.gain(0.8)).connect(ch.wet);

    // shared "distance" echo for animal calls and bells
    this.echo = this.keep(ctx.createDelay(1.0));
    this.echo.delayTime.value = 0.33;
    const echoLp = this.filter('lowpass', 1400);
    this.echo.connect(echoLp).connect(this.gain(0.35)).connect(this.echo);
    echoLp.connect(this.tone);

    this.wild = new Nature(this, this.tone, ch.wet);

    // drone
    const droneLp = this.filter('lowpass', 240, 3);
    const sweep = lfo(ctx, 0.031, 110);
    this.keep(sweep.osc); this.keep(sweep.out);
    sweep.out.connect(droneLp.frequency);
    const droneGain = this.gain(0);
    droneGain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 6);
    droneLp.connect(droneGain).connect(this.tone);
    for (const [f, type, det, lvl] of [[mtof(D - 24), 'sawtooth', -7, 0.5], [mtof(D - 24), 'sawtooth', 6, 0.5], [mtof(D - 12), 'sine', 0, 0.6], [mtof(D - 17), 'triangle', 3, 0.25]] as const) {
      const o = this.keep(ctx.createOscillator());
      o.type = type;
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(this.gain(lvl)).connect(droneLp);
      o.start();
    }

    // pads
    this.padIn = this.filter('lowpass', 750, 1);
    this.padDuck = this.gain(1);
    this.padIn.connect(this.padDuck).connect(this.tone);

    // bells: dulled by distance, off to one side
    this.bellIn = this.gain(1);
    const bellLp = this.filter('lowpass', 2600);
    const bellPan = this.panner(0.3);
    this.bellIn.connect(bellLp).connect(bellPan).connect(this.tone);
    bellPan.connect(this.gain(0.5)).connect(this.echo);
  }

  start(): void {
    this.engine.onNowPlaying(darkTitle());
    this.startWind();
    this.wild.crickets(0.045, 5);
    this.harmony();
    this.later(rand(4, 9), () => this.bells());
    this.later(rand(7, 14), () => this.animal());
    this.later(rand(12, 25), () => this.creak());
    this.later(rand(90, 150), () => this.carillon());
  }

  /* ---------------- harmony ---------------- */

  private harmony(): void {
    const t = this.ctx.currentTime + 0.05;
    const c = CHORDS[this.chordIdx];
    const dur = rand(14, 26);
    this.voicing = voice(D + c.root, c.q, 57, this.voicing);
    if (!this.carillonPlaying) {
      padChord(this.ctx, this.padIn, t, dur, this.voicing.map(mtof), 0.075, {
        attack: 6, release: 9, spread: 5, types: ['triangle', 'sine'], mix: 0.8,
      });
    }
    // weighted back toward the tonic
    this.chordIdx = Math.random() < 0.25 ? 0 : pick(MOVES[this.chordIdx]);
    this.later(dur, () => this.harmony());
  }

  private bells(): void {
    if (!this.carillonPlaying) {
      const c = CHORDS[this.chordIdx];
      const tones = chordTones(D + c.root, c.q, 62, 79);
      const n = Math.random() < 0.3 ? 3 : 1;
      let t = this.ctx.currentTime + 0.05;
      let i = Math.floor(Math.random() * tones.length);
      for (let k = 0; k < n; k++) {
        bell(this.ctx, this.bellIn, t, mtof(tones[i]), rand(0.25, 0.45), 1.3, this.limiter);
        t += rand(1.4, 2.4);
        i = Math.max(0, i - 1);
      }
    }
    this.later(rand(7, 16), () => this.bells());
  }

  /* ---------------- wind ---------------- */

  private startWind(): void {
    const ctx = this.ctx;
    const layer = (buf: AudioBuffer, type: BiquadFilterType, freq: number, q: number, level: number, wander: [number, number]) => {
      const src = this.keep(loopSource(ctx, buf));
      const filt = this.filter(type, freq, q);
      const gain = this.gain(level * 0.5);
      src.connect(filt).connect(gain).connect(this.ch.dry); // wind stays dry: it's "right here"
      // gusts: every ~1.5 s glide the filter frequency and level to new targets
      const gust = () => {
        const now = ctx.currentTime;
        const strength = Math.random();
        filt.frequency.setTargetAtTime(wander[0] + (wander[1] - wander[0]) * strength, now, 1.2);
        gain.gain.setTargetAtTime(level * (0.3 + strength * 0.9), now, 1.0);
        this.later(1.2 + Math.random() * 1.8, gust);
      };
      gust();
    };
    layer(this.engine.brown, 'bandpass', 350, 0.6, 0.9, [180, 650]); // low roar
    layer(this.engine.white, 'bandpass', 900, 9, 0.05, [600, 1500]); // thin whistle through branches
  }

  /* ---------------- creatures & creaks ---------------- */

  private animal(): void {
    if (Math.random() < 0.55) this.owl(); else this.crow();
    this.later(7 + Math.random() * 14, () => this.animal());
  }

  private hoo(t: number, dur: number, f: number, out: AudioNode): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(f * 1.04, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(f * 0.93, t + dur);
    const vib = ctx.createOscillator();
    vib.frequency.value = 6;
    const vibAmt = ctx.createGain();
    vibAmt.gain.value = 3;
    vib.connect(vibAmt).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.06);
    g.gain.setValueAtTime(0.12, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    osc.connect(g).connect(out);
    osc.start(t); vib.start(t);
    osc.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    osc.onended = () => { osc.disconnect(); vib.disconnect(); vibAmt.disconnect(); g.disconnect(); };
  }

  /** A one-shot little output chain that removes itself later. */
  private callOut(type: BiquadFilterType, freq: number, q: number, seconds: number): StereoPannerNode {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    pan.connect(f);
    f.connect(this.tone);
    f.connect(this.echo);
    window.setTimeout(() => { pan.disconnect(); f.disconnect(); }, seconds * 1000);
    return pan;
  }

  private owl(): void {
    const t = this.ctx.currentTime + 0.05;
    const out = this.callOut('lowpass', 900, 0.7, 4);
    const f = 360 + Math.random() * 40;
    this.hoo(t, 0.55, f, out);
    this.hoo(t + 0.95, 0.22, f * 1.02, out);
    this.hoo(t + 1.3, 0.6, f, out);
  }

  private crow(): void {
    const ctx = this.ctx;
    const out = this.callOut('bandpass', 1300, 2.5, 3);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh(((i / 255) * 2 - 1) * 4);
    shaper.curve = curve;
    shaper.connect(out);
    window.setTimeout(() => shaper.disconnect(), 3000);
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + 0.05 + i * 0.42;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, t);
      osc.frequency.linearRampToValueAtTime(520, t + 0.1);
      osc.frequency.linearRampToValueAtTime(430, t + 0.28);
      const am = ctx.createOscillator();
      am.frequency.value = 55;
      const amGain = ctx.createGain();
      amGain.gain.value = 0.025;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
      am.connect(amGain).connect(g.gain);
      osc.connect(g).connect(shaper);
      osc.start(t); am.start(t);
      osc.stop(t + 0.32); am.stop(t + 0.32);
      osc.onended = () => { osc.disconnect(); am.disconnect(); amGain.disconnect(); g.disconnect(); };
    }
  }

  /**
   * Creaking wood / an old gate: a very low sawtooth whose pitch stutters
   * (stick-slip friction) excites two resonant band-passes, plus a little
   * noise grit.
   */
  private creak(): void {
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.05;
    const dur = rand(0.7, 1.6);
    const out = this.callOut('bandpass', rand(600, 900), 6, dur + 3);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    let f = rand(28, 45);
    osc.frequency.setValueAtTime(f, t);
    for (let k = 0.05; k < dur; k += rand(0.04, 0.12)) {
      f = Math.max(14, f + rand(-12, 10));
      osc.frequency.setValueAtTime(f, t + k);
    }
    const res2 = ctx.createBiquadFilter();
    res2.type = 'bandpass';
    res2.frequency.value = rand(1300, 1900);
    res2.Q.value = 9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.08);
    g.gain.setValueAtTime(0.32, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    osc.connect(g);
    g.connect(out);
    g.connect(res2).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
    osc.onended = () => { osc.disconnect(); res2.disconnect(); g.disconnect(); };
    noiseBurst(ctx, out, this.engine.white, t, dur, 0.05, 'bandpass', 2400, 1800, 4);
    this.later(rand(18, 42), () => this.creak());
  }

  /* ---------------- the far-off carillon ---------------- */

  private carillon(): void {
    const ctx = this.ctx;
    this.carillonPlaying = true;
    this.padDuck.gain.setTargetAtTime(0.25, ctx.currentTime, 2);
    if (!this.carBells) {
      // far-off tower: off to one side, high end dulled by distance
      const lp = this.filter('lowpass', 3500);
      const pan = this.panner(-0.35);
      this.carBells = this.gain(1.6);
      const comp = this.keep(ctx.createDynamicsCompressor());
      comp.threshold.value = -12;
      comp.ratio.value = 4;
      this.carBells.connect(comp).connect(lp).connect(pan);
      pan.connect(this.tone);
      pan.connect(this.gain(0.8)).connect(this.echo);
      // low drone under the bells, like an organ heard through a church wall
      this.carPad = this.gain(0.5);
      this.carPad.connect(this.filter('lowpass', 500)).connect(comp);
    }
    this.bar = 0;
    this.nextBarT = ctx.currentTime + 1.5;
    this.scheduleBar();
  }

  /** Schedules the next bar shortly before it is due (ported from the original). */
  private scheduleBar(): void {
    const ctx = this.ctx;
    const t0 = Math.max(this.nextBarT, ctx.currentTime + 0.05);
    const { root, kind, melody } = SONG[this.bar];
    const barLen = melody.reduce((sum, [, beats]) => sum + beats, 0) * BEAT;
    // slight human/mechanical unevenness in the bell ringer's timing
    const jit = () => (Math.random() - 0.5) * 0.03;
    let t = t0;
    for (const [semi, beats] of melody) {
      if (semi !== null) bell(ctx, this.carBells, t + jit(), semiHz(semi), 1);
      t += beats * BEAT;
    }
    // choro-style "um-pa": bass bell on beat 1, chord bells on beat 2
    if (root !== undefined) {
      const third = root + (kind === 'm' ? 3 : 4);
      const upper = root + (kind === '7' ? 10 : 7);
      const bass = fold(root, -14);
      bell(ctx, this.carBells, t0 + jit(), semiHz(bass), 1.1, 1.6);
      const tb = t0 + BEAT + jit();
      bell(ctx, this.carBells, tb, semiHz(fold(third, -7)), 0.3);
      bell(ctx, this.carBells, tb + 0.02, semiHz(fold(upper, -7)), 0.25);
      padChord(ctx, this.carPad, t0, barLen, [semiHz(bass - 12), semiHz(bass - 12), semiHz(bass - 12) * 1.5], 0.06 * 1.7, {
        attack: 0.6, release: 0.8, spread: 4, types: ['triangle', 'triangle'], mix: 1,
      });
    }
    this.bar++;
    this.nextBarT = t0 + barLen;
    if (this.bar >= SONG.length) {
      // tune finished: let it ring out, bring the pads back, play again in a few minutes
      this.later(this.nextBarT - ctx.currentTime + 4, () => {
        this.carillonPlaying = false;
        this.padDuck.gain.setTargetAtTime(1, this.ctx.currentTime, 3);
      });
      this.later(this.nextBarT - ctx.currentTime + rand(240, 420), () => this.carillon());
      return;
    }
    this.later(Math.max(0, this.nextBarT - ctx.currentTime - 0.3), () => this.scheduleBar());
  }
}

export const darkAmbient = (engine: AudioEngine, ch: Channel) => new DarkPiece(engine, ch);
