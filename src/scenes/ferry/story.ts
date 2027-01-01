/**
 * What happens on the night ferry, and when. Only rules: no drawing, no sound
 * and no imports, so it can be tested on its own (tests/ferry-story.test.ts).
 *
 * calm -> absence (they go, one by one) -> alone -> glass (they are still in
 * the windows; bring back what they left) -> home (take your seat) -> done
 */
export type Stage = 'calm' | 'absence' | 'alone' | 'glass' | 'home' | 'done';
/** here, gone, settled (their thing is on their seat; nobody has looked away yet), back. */
export type Where = 'here' | 'gone' | 'settled' | 'back';
export type StoryEvent = { type: 'leave' | 'back'; i: number } | { type: 'blackout' | 'steps' | 'door' | 'figure' };
export interface View {
  /** Passenger i's present place (or their seat in the glass) is in view or close by. */
  noticed(i: number): boolean;
  /** You have a clear look at passenger i right now. */
  seen(i: number): boolean;
  inside: boolean;
}

export const TIMES = {
  /** Before the first one goes. */
  calm: 120,
  /** From one to the next, shorter each time. */
  gap: (gone: number) => 28 - 2 * gone,
  /** Extra wait for somebody you have not seen yet. */
  patience: 40,
  /** How long a place must be out of view. */
  unseen: 1.2,
  /** Alone before the lights go out. */
  alone: 20,
};

export class Story {
  stage: Stage = 'calm';
  where: Where[] = [];
  held: number | null = null;
  clock = 0;
  private known: boolean[] = [];
  private hidden: number[] = [];
  private since = 0;
  private things: readonly boolean[];
  private late: number;

  /** `things[i]`: passenger i leaves something behind. `late`: whose thing turns up only after the others are returned. */
  constructor(things: readonly boolean[], late: number) {
    this.things = things;
    this.late = late;
    this.reset();
  }

  reset(): void {
    this.stage = 'calm';
    this.where = this.things.map(() => 'here');
    this.known = this.things.map(() => false);
    this.hidden = this.things.map(() => 0);
    this.held = null;
    this.clock = this.since = 0;
  }

  get present(): number { return this.where.filter((w) => w === 'here' || w === 'back').length; }
  get placed(): number { return this.things.filter((t, i) => t && (this.where[i] === 'settled' || this.where[i] === 'back')).length; }
  private get wanted(): number { return this.things.filter(Boolean).length; }

  /** Passenger i's thing lies where they were. */
  lying(i: number): boolean {
    return this.things[i] && this.where[i] === 'gone' && this.held !== i && (i !== this.late || (this.stage === 'glass' && this.placed >= this.wanted - 1));
  }

  tick(dt: number, view: View): StoryEvent[] {
    const out: StoryEvent[] = [];
    this.clock += dt;
    this.since += dt;
    this.where.forEach((_, i) => {
      if (view.seen(i)) this.known[i] = true;
      this.hidden[i] = view.noticed(i) ? 0 : this.hidden[i] + dt;
    });
    if (this.stage === 'calm' || this.stage === 'absence') {
      const gone = this.where.length - this.present, wait = gone ? TIMES.gap(gone) : TIMES.calm, patient = this.since >= wait + TIMES.patience;
      const met = gone > 0 || patient || this.known.filter(Boolean).length >= 4;
      if (this.since >= wait && met) {
        const i = this.where.findIndex((w, k) => w === 'here' && this.hidden[k] >= TIMES.unseen && (this.known[k] || patient));
        if (i >= 0) {
          this.where[i] = 'gone';
          this.since = 0;
          this.stage = this.present ? 'absence' : 'alone';
          out.push({ type: 'leave', i });
        }
      }
    } else if (this.stage === 'alone') {
      if (this.since >= TIMES.alone && view.inside) { this.stage = 'glass'; this.since = 0; out.push({ type: 'blackout' }); }
    } else if (this.stage === 'glass' || this.stage === 'home') {
      this.where.forEach((w, i) => {
        const may = w === 'settled' || (this.stage === 'home' && w === 'gone');
        if (may && this.hidden[i] >= TIMES.unseen) { this.where[i] = 'back'; out.push({ type: 'back', i }); }
      });
    }
    return out;
  }

  take(i: number): boolean {
    if (this.stage !== 'glass' || this.held !== null || !this.lying(i)) return false;
    this.held = i;
    return true;
  }

  /** Puts what you hold on the seat of passenger `i`. */
  give(i: number): { ok: boolean; events: StoryEvent[] } {
    if (this.held === null || this.held !== i) return { ok: false, events: [] };
    this.where[i] = 'settled';
    this.hidden[i] = 0;
    this.held = null;
    const n = this.placed, left = this.wanted - n;
    if (!left) this.stage = 'home';
    return { ok: true, events: left === 1 ? [{ type: 'figure' }] : n === 1 ? [{ type: 'steps' }] : n === 2 ? [{ type: 'door' }] : [] };
  }

  /** You sit down in your own seat. */
  sit(): 'early' | 'end' | 'free' {
    return this.stage === 'home' ? 'end' : this.stage === 'done' || this.stage === 'calm' ? 'free' : 'early';
  }
  finish(): void {
    this.stage = 'done';
    this.where = this.where.map(() => 'back');
    this.held = null;
  }
}
