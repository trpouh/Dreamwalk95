/**
 * Look-ahead step sequencer ("A Tale of Two Clocks" pattern).
 *
 * A JS timer wakes up every 25 ms and schedules every step whose start time
 * falls within the next `ahead` seconds, using the sample-accurate
 * AudioContext clock for the actual note times. The JS timer only has to be
 * roughly on time; the audio never jitters. Background tabs throttle timers to
 * ~1 s, so the look-ahead grows while the page is hidden.
 *
 * Steps are 16th notes by default; `onStep(step, time, stepDur)` gets the
 * running step counter and the exact audio time of that step.
 */
export class Sequencer {
  private timer = 0;
  private nextT = 0;
  private step = 0;
  private stepsPerBeat: number;

  constructor(
    private ctx: AudioContext,
    public bpm: number,
    private onStep: (step: number, time: number, stepDur: number) => void,
    stepsPerBeat = 4,
  ) {
    this.stepsPerBeat = stepsPerBeat;
  }

  get stepDur(): number { return 60 / this.bpm / this.stepsPerBeat; }

  start(at = this.ctx.currentTime + 0.1): void {
    this.nextT = at;
    this.step = 0;
    this.timer = window.setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop(): void {
    window.clearInterval(this.timer);
  }

  private tick(): void {
    if (this.ctx.state !== 'running') return;
    const ahead = document.hidden ? 1.5 : 0.2;
    // if we fell far behind (e.g. context was suspended), skip forward
    if (this.nextT < this.ctx.currentTime - 0.5) this.nextT = this.ctx.currentTime + 0.05;
    while (this.nextT < this.ctx.currentTime + ahead) {
      const dur = this.stepDur;
      this.onStep(this.step, this.nextT, dur);
      this.nextT += dur;
      this.step++;
    }
  }
}
