import type { AudioEngine, Channel, Piece } from '../engine';

/**
 * Bookkeeping shared by all pieces: timers that die with the piece, long-
 * lived sources/nodes that are stopped and disconnected after the fade-out.
 */
export abstract class PieceBase implements Piece {
  readonly ctx: AudioContext;
  protected stopped = false;
  private timers = new Set<number>();
  private sources: AudioScheduledSourceNode[] = [];
  private nodes: AudioNode[] = [];

  constructor(readonly engine: AudioEngine, readonly ch: Channel) {
    this.ctx = engine.ctx!;
  }

  abstract start(): void;

  /** setTimeout that is cancelled when the piece stops and waits while audio is suspended. */
  later(seconds: number, fn: () => void): void {
    if (this.stopped) return;
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (this.stopped) return;
      if (this.ctx.state !== 'running') { this.later(0.5, fn); return; }
      fn();
    }, seconds * 1000);
    this.timers.add(id);
  }

  /** Tracks a long-lived source so it is stopped with the piece. */
  keep<T extends AudioNode>(n: T): T {
    if (n instanceof AudioScheduledSourceNode) this.sources.push(n);
    else this.nodes.push(n);
    return n;
  }

  /** Creates a node chain and tracks every node. */
  gain(v: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return this.keep(g);
  }
  filter(type: BiquadFilterType, f: number, q = 0.7, gainDb = 0): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.gain.value = gainDb;
    return this.keep(b);
  }
  panner(p: number): StereoPannerNode {
    const s = this.ctx.createStereoPanner();
    s.pan.value = p;
    return this.keep(s);
  }

  /** Called on stop before cleanup; subclasses stop sequencers here. */
  protected onStop(): void {}

  stop(seconds: number): void {
    this.stopped = true;
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
    this.onStop();
    window.setTimeout(() => {
      for (const s of this.sources) { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); }
      for (const n of this.nodes) n.disconnect();
    }, (seconds + 0.5) * 1000);
  }
}
