import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { hat, kick, reed, snare } from '../instruments';
import { VoiceLimiter, chorus, fmNote, lfo, loopSource, mtof, tapeDelay } from '../synth';
import { pick, rand, voice, type Quality } from '../theory';
import { vaporTitle } from '../titles';

/**
 * Afterlife Resort: hotel-lounge smooth jazz played back too slowly. Drum
 * machine with a big gated snare, slap bass, chorused electric piano stabs
 * and a reed lead with a real tune. 72 bpm, four to the bar.
 */

/** Root (semitones above the key) and quality, one bar each. */
type Bar = readonly [number, Quality];
const A: Bar[] = [[5, 'maj9'], [4, 'min7'], [2, 'min9'], [7, 'dom9']];
const B: Bar[] = [[10, 'maj9'], [9, 'min7'], [8, 'maj7'], [7, 'sus2']];

/** Tune: [step in the 4-bar phrase (16ths), semitones above the key, length in steps]. */
type Note = readonly [number, number, number];
const TUNE_A: Note[] = [
  [0, 16, 5], [6, 19, 2], [8, 21, 7], [16, 19, 3], [20, 16, 3], [24, 14, 7],
  [32, 12, 3], [35, 14, 3], [38, 16, 2], [40, 21, 7], [48, 23, 4], [52, 21, 4], [56, 19, 7],
];
const TUNE_B: Note[] = [
  [2, 14, 2], [4, 17, 4], [8, 21, 7], [18, 19, 2], [20, 16, 8], [32, 15, 4], [36, 19, 4], [40, 24, 7], [50, 21, 2], [52, 19, 10],
];

/** What plays in each 4-bar section. */
interface Section { chords: Bar[]; drums: 0 | 1 | 2; bass: boolean; tune: Note[] | null }
const FORM: Section[] = [
  { chords: A, drums: 0, bass: false, tune: null },
  { chords: A, drums: 1, bass: true, tune: null },
  { chords: A, drums: 2, bass: true, tune: TUNE_A },
  { chords: B, drums: 2, bass: true, tune: TUNE_B },
  { chords: A, drums: 2, bass: true, tune: TUNE_A },
  { chords: B, drums: 1, bass: true, tune: null },
  { chords: B, drums: 0, bass: true, tune: TUNE_B },
];

class AfterlifePiece extends PieceBase {
  readonly level = 1.5;
  private seq: Sequencer;
  private key = pick([48, 49, 51]);
  private section = 0;
  private voicing: number[] | undefined;
  private kit: GainNode;
  private room: GainNode;
  private keys: GainNode;
  private lead: GainNode;
  private bass: GainNode;
  private wobble: GainNode;
  private limiter: VoiceLimiter;
  private wild: Nature;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const ctx = this.ctx;
    this.limiter = new VoiceLimiter(ctx, 18);
    this.seq = new Sequencer(ctx, 72, (s, t, d) => this.step(s, t, d));
    const tape = this.filter('lowpass', 7000, 0.4);
    tape.connect(ch.dry);

    // the whole band drifts in pitch like a stretched cassette
    this.wobble = this.gain(1);
    const w = lfo(ctx, 0.42, 8);
    this.keep(w.osc); this.keep(w.out);
    w.out.connect(this.wobble);

    this.kit = this.gain(0.75);
    this.kit.connect(tape);
    this.room = this.gain(0.35);
    this.room.connect(ch.wet);

    this.keys = this.gain(1);
    const ch1 = chorus(ctx, 0.8, 4);
    ch1.lfos.forEach((n) => this.keep(n));
    this.keep(ch1.input); this.keep(ch1.output);
    this.keys.connect(ch1.input);
    ch1.output.connect(this.gain(0.55)).connect(tape);
    ch1.output.connect(this.gain(0.2)).connect(ch.wet);

    this.bass = this.gain(0.8);
    this.bass.connect(this.filter('lowpass', 1400)).connect(tape);

    this.lead = this.gain(1);
    this.lead.connect(tape);
    this.lead.connect(this.gain(0.7)).connect(ch.wet);
    const echo = tapeDelay(ctx, (60 / 72) * 0.75, 0.35, 2000);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    this.lead.connect(echo.input);
    echo.output.connect(this.gain(0.35)).connect(tape);

    this.wild = new Nature(this, ch.dry, ch.wet);
    this.keep(loopSource(ctx, engine.vinyl)).connect(this.filter('highpass', 900)).connect(this.gain(0.06)).connect(ch.dry);
  }

  start(): void {
    this.engine.onNowPlaying(vaporTitle());
    this.seq.start();
    this.wild.wind(0.2, 0.5);
    this.wild.waves(0.09, 0.3);
    this.wild.cicadas(0.05);
    this.wild.birds(0.02, ['gull'], 22);
  }
  protected onStop(): void { this.seq.stop(); }

  private step(step: number, at: number, sd: number): void {
    const pos = step % 64, s = step % 16, bar = Math.floor(pos / 16);
    if (step > 0 && pos === 0) {
      this.section++;
      if (this.section >= FORM.length) {
        // next "track": same band, new key, straight into the groove
        this.section = 1;
        this.key = pick([46, 48, 49, 51].filter((k) => k !== this.key));
        this.engine.onNowPlaying(vaporTitle());
      }
    }
    const { chords, drums, bass, tune } = FORM[this.section];
    const [root, q] = chords[bar];
    const t = at + (s % 2 ? sd * 0.22 : 0); // swing
    const { ctx } = this, noise = this.engine.white;

    if (drums) {
      if (s === 0 || s === 10 || (drums === 2 && s === 7)) kick(ctx, this.kit, t, 0.75);
      if (s === 4 || s === 12) {
        snare(ctx, this.kit, noise, t, 0.36, 180, 0.24);
        snare(ctx, this.room, noise, t, 0.6, 180, 0.3);
      }
      if (s % 2 === 0) hat(ctx, this.kit, noise, t, s % 4 === 2 ? 0.13 : 0.07, s === 14 ? 0.22 : 0.05);
      else if (drums === 2 && Math.random() < 0.35) hat(ctx, this.kit, noise, t, 0.04);
      if (drums === 2 && bar === 3 && s >= 13) snare(ctx, this.kit, noise, t, 0.16 + (s - 13) * 0.05, 230 - s * 4, 0.12);
    }

    if (bass) {
      const low = this.key - 12 + root - (root > 5 ? 12 : 0);
      const line: Record<number, number> = { 0: 0, 3: 12, 6: 7, 10: 0, 11: 12, 14: 10 };
      const n = line[s];
      if (n !== undefined && !(n === 10 && q.startsWith('maj'))) {
        // slapped notes are brighter and shorter
        fmNote(ctx, this.bass, t, mtof(low + n), n === 12 ? 0.3 : 0.4, { ratio: 1, index: n === 12 ? 5 : 2.6, sustainIndex: 0.3, decay: n === 12 ? 0.4 : 0.9, limiter: this.limiter });
      }
    }

    if (s === 0 || s === 6 || (s === 11 && drums === 2)) {
      if (s === 0) this.voicing = voice(this.key + root, q, 62, this.voicing);
      for (const n of this.voicing ?? []) {
        fmNote(ctx, this.keys, t + rand(0, 0.015), mtof(n), s === 0 ? 0.12 : 0.075, { ratio: 14, index: 0.5, sustainIndex: 0.02, decay: s === 0 ? 3 : 0.9, wobble: this.wobble });
        fmNote(ctx, this.keys, t, mtof(n), s === 0 ? 0.1 : 0.06, { ratio: 1, index: 1.4, decay: s === 0 ? 3.4 : 1, wobble: this.wobble });
      }
    }

    for (const [p, semi, len] of tune ?? []) {
      if (p === pos) reed(ctx, this.lead, t, len * sd * 0.95, this.key + 12 + semi, 0.17, this.key + 12 + semi - (len > 4 ? 2 : 1));
    }
  }
}

export const afterlife = (engine: AudioEngine, ch: Channel) => new AfterlifePiece(engine, ch);
