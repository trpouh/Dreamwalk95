# Night Ferry rework and menu: implementation plan

**Goal:** Give the ferry noticeable passengers, a slow eerie build-up and a goal
(bring everyone back, then take your seat), and make the menu less crowded.

**Architecture:** `story.ts` holds all rules as a plain class without imports and
returns events; `index.ts` turns events into pictures and sound. Reflections of
missing passengers sit on render layer 2, which only the window cameras see.

**Tech stack:** TypeScript, three.js, Web Audio, `node --test` (Node 24). No new dependencies.

**Spec:** `docs/superpowers/specs/2027-01-01-night-ferry-and-menu-design.md`

## Global constraints

- No jump scares, chase, death, timer, map marker or harbour. The far light never gets closer.
- Nobody appears or disappears in view. Where that cannot be promised, the lights go out first.
- Nothing is committed until the user asks.

## Review focus

- Sitting in 9C too early: a note, never the ending.
- Staying on deck or in one seat all the time: the story still moves on (patience times).
- Leaving the world half-way and entering again: everything is reset.
- Holding something and pressing E at a door or machine: the door still works, the thing is kept.
- Menu opened from a running world: that world stays selected and visible in the list.

## Task 1: Rules (`src/scenes/ferry/story.ts`, `tests/ferry-story.test.ts`, `package.json`)

Interface: `new Story(things: boolean[], last: number)`; `reset()`;
`tick(dt, { noticed(i), seen(i), inside }): StoryEvent[]`; `take(i)`; `give(i): boolean`;
`sit(): 'early' | 'end' | 'later'`; `finish()`; getters `present`, `placed`, `held`, `stage`.

- [x] Tests first: nobody leaves in the first 120 s; nobody leaves while noticed; the unseen
  leave only after the patience time; the blackout waits until you are inside; one thing at a
  time; a wrong owner changes nothing; the last thing appears only after four; passengers
  return only unnoticed; sitting early does not end it; reset restores everything.
- [x] Implement, `npm test` passes.

## Task 2: People and ship (`layout.ts`, `build.ts`, `prints.ts`)

- [x] Nine `SOULS`, each with a reflected seat `glass`; `YOURS` is 9C; start at the bow facing aft.
- [x] `person()` returns a body with a separate `head` that can turn. Row number plates.

## Task 3: Scene (`index.ts`, `look.ts`)

- [x] Uniforms `uGlass` and `uBulk`; the window pass shows a fully lit room with the missing in it.
- [x] Holding a thing: its owner alone looks at you, and the lamp over their seat flickers.
- [x] Blackout, door, figure, ending.

## Task 4: Sound (`audio/presets/ferry.ts`)

- [x] Coughs and pages while people are aboard, steps overhead, music that returns with them.

## Task 5: Menu (`ui/menu.ts`, `ui/styles.css`, `main.ts`)

- [x] Small scrolling list, large name and description, arrow keys, narrow layout.

## Task 6: Check and document

- [x] `npm test`, `npm run build`, a scripted play-through in Chrome with screenshots.
- [x] README and TECHNICAL.md.
