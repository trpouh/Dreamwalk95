# The Drowned Ring

Status: approved in conversation ("build without me").

**Intent.** One picture, made playable: a tiny coloured boat on glowing green
water before something enormous, old and dark. Seen from the side, always far away.

**Goal.** Wake the four eyes of the ring with four old lamps, so that it turns.

- **You** are the ferryman. A D pole along, W S to the far or near side. Strokes, then a long glide.
- **Light.** You see what light touches: a strip of water at the start, and whatever the lamps reach.
  White birds wait at whatever still needs you, and fly ahead to the next place.
- **Lamps.** One is overgrown (pull the vines off), one has lost its glass (it lies in the reeds),
  one works at once, one drifts on a raft (tow it to its post). Then hold the lamp and turn its beam
  until it rests on an eye. Birds sleep on one of the eyes and have to fly first.
- **Ending.** The ring turns, the water sinks, the dark inside opens. Pole into it. Afterwards the
  swamp lies in daylight and is yours to wander.
- **Look.** Near-black brown, film grain, painted concrete with moss, bone white, acid green water.
  Only the boat has bright colour. Dark reeds and broken posts frame the front.
- **Not included.** No text on screen beyond prompts, no failing, no timer.

**Build.** `src/scenes/drowned/`: `works.ts` (rules, no imports, tested), `layout.ts`, `look.ts`,
`build.ts`, `boat.ts`, `birds.ts`, `index.ts`; music in `audio/presets/drowned.ts`.
Alternatives: a painted 2D backdrop (cannot pull the camera back or pass through the ring) and
first person (loses the tiny boat). A 3D world with a long lens gives both.
