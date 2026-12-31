import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { mtof } from '../synth';
import { pick, rand } from '../theory';

/**
 * A Thousand Steeples: an organ heard through stone. At first there is only
 * wind and the lowest pipe; every bell you ring opens one more rank, and the
 * fifth turns the harmony from minor to major.
 */

const A = ['Ridge Walk', 'Fog Mass', 'The Man in the Hat', 'Winter Vespers', 'Snow on Slate', 'Five Bells', 'Plate No. 12', 'Lead and Stone', 'Low Procession'];
const B = ['(1909)', '(Silver Print)', '(Unattended)', '(Negative)', '(Evening)', '', ''];
const title = () => `${pick(A)} ${pick(B)}`.trim();

/** Bass first, then voices from low to high. F minor, and what it becomes. */
const DARK: readonly (readonly number[])[] = [[29, 48, 53, 56, 60, 68], [25, 49, 53, 56, 61, 65], [34, 49, 53, 58, 61, 70], [24, 48, 52, 55, 60, 67], [32, 51, 56, 60, 63, 68], [22, 46, 53, 58, 61, 65]];
const BRIGHT: readonly (readonly number[])[] = [[29, 48, 53, 57, 60, 69], [34, 50, 53, 58, 65, 70], [24, 48, 55, 60, 64, 67], [26, 50, 53, 57, 62, 69], [31, 50, 55, 58, 62, 70], [36, 48, 52, 58, 64, 72]];

class SteeplesPiece extends PieceBase {
  readonly level = 1.0;
  private organ: GainNode;
  private stone: BiquadFilterNode;
  private wave: PeriodicWave;
  private bells = 0;
  private at = 0;
  private count = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    // principal pipes: strong octaves, a weak fifth
    this.wave = ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, 0.55, 0.16, 0.3, 0.04, 0.09, 0.02, 0.1]));
    this.stone = this.filter('lowpass', 480, 0.4);
    this.organ = this.gain(1);
    this.organ.connect(this.stone);
    this.stone.connect(this.gain(0.3)).connect(ch.dry);
    this.stone.connect(this.gain(1)).connect(ch.wet);
    const nature = new Nature(this, ch.dry, ch.wet);
    nature.wind(0.42, 0.12);
  }

  start(): void {
    this.engine.onNowPlaying(title());
    this.later(1.5, () => this.next());
  }

  trigger(event: string, data: Record<string, number> = {}): void {
    if (event !== 'bells') return;
    if (data.n === this.bells) return;
    this.bells = data.n ?? 0;
    this.stone.frequency.setTargetAtTime(480 + this.bells * 330, this.ctx.currentTime, 4);
    if (this.bells === 5) { this.at = 0; this.engine.onNowPlaying('Clearing (Coloured by Hand)'); }
  }

  private pipe(t: number, midi: number, dur: number, level: number): void {
    const { ctx } = this, env = ctx.createGain(), nodes: AudioNode[] = [env];
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + 1.1);
    env.gain.setValueAtTime(level, t + dur);
    env.gain.linearRampToValueAtTime(0, t + dur + 1.8);
    env.connect(this.organ);
    for (const cents of [-3, 4]) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(this.wave);
      o.frequency.value = mtof(midi);
      o.detune.value = cents + rand(-1, 1);
      o.connect(env);
      o.start(t);
      o.stop(t + dur + 1.9);
      nodes.push(o);
      if (cents > 0) o.onended = () => nodes.forEach((n) => n.disconnect());
    }
  }

  private next(): void {
    const chords = this.bells >= 5 ? BRIGHT : DARK, c = chords[this.at % chords.length], t = this.ctx.currentTime + 0.05;
    const dur = rand(7, 9.5) - this.bells * 0.35;
    this.pipe(t, c[0] + 12, dur, 0.13);
    if (this.bells > 1) this.pipe(t, c[0] + 24, dur, 0.05);
    // each bell adds a voice; they enter one after another
    for (let i = 0; i < this.bells; i++) this.pipe(t + i * rand(0.2, 0.6), c[1 + i], dur - i * 0.3, 0.05);
    this.at++;
    if (++this.count % 18 === 0) this.engine.onNowPlaying(title());
    this.later(dur + 0.5, () => this.next());
  }
}

export const steeples = (engine: AudioEngine, ch: Channel) => new SteeplesPiece(engine, ch);
