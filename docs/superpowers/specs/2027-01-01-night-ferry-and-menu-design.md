# Night Ferry rework and a calmer menu

Status: approved and built. Items marked *(proposal)* were not asked for in
these words.

## Intent

The ferry should feel calm at first. Then you notice you haven't seen another
passenger in a while. It should be eerier than it is now, have passengers you
really notice, and have a goal. The menu is crowded with 16 worlds.

## Today

- Five passengers, easy to miss: three seated far apart with their backs to
  you, one behind you at the machines, one on deck. The first can go after
  38 s, and all can be gone in about three minutes.
- No goal and no ending. After the lamps fail nothing more happens.
- The menu is one column of names, its text already shrunk to fit. Each
  world's description is only a tooltip.

## The goal: bring everyone back *(proposal)*

1. **Your seat.** You start with a ticket: ROW 9, SEAT C. Somebody is asleep
   in it. You can sit anywhere else, or look around.
2. **They go.** One at a time, unseen. Five of them leave something behind:
   cup, phone, jacket, can, cigarette (all exist already).
3. **The windows.** The room is empty, but the glass shows the passengers
   still seated, and not where they sat before.
4. **Return their things.** Pick one up with E (one at a time). Find its owner
   in the reflection, go to that seat in the real room, and put it down with E.
   The lamp above comes back on and the owner is there again once you look away.
5. **Take your seat.** When all five things are returned, everyone is back
   except in one seat: yours. Sit down. The picture fades, and you wake on a
   calm ship with the clock running again. You can stay as long as you like.

You cannot fail or die. A wrong seat only gets the prompt NOT THEIRS.
The ticket is shown as the opening hint. The board by the cafeteria shows
progress: ON BOARD 001, rising as people return.

## The build-up

Each stage has a minimum time and then waits for the right moment (the
approach chosen).

| Stage | What happens | Waits for |
|---|---|---|
| Calm, 2 min or more | Nine passengers, some facing you. They breathe, shift, cough, turn a page. | You have had most of them in view |
| Absence | One goes at a time, with longer gaps in the music. Lamps and TV change as now. | You have seen that person, and are now looking away |
| Windows | Reflections stay seated. Their heads turn towards you as you return things. | You are inside and near a window |
| Something aboard | Footsteps overhead, a door opens by itself, then a figure at the far rail, gone when you come near. The board counts one too many. | The first, second and fourth things returned |

The figure stands where the cigarette lies, so the last thing draws you out
on deck.

## How it is built

- `layout.ts`: nine passengers, which five leave things, their seats in the
  reflection, the player's seat.
- `build.ts`: heads become separate meshes so they can turn. Seat rows get
  numbers.
- New `story.ts`: the stages and their conditions, kept out of `index.ts`.
- Reflections: `reflect()` already draws the room again for the windows.
  Passengers on their own render layer appear only in that pass. The glass
  must be made clearer, since the goal depends on reading it.
- `audio/presets/ferry.ts`: coughs, a page, steps overhead. Music returns as
  people do.
- README and TECHNICAL.md are updated.

## Menu

- Left: a small list of worlds at one fixed size, scrolling when it does not
  fit, with the selected one kept in view.
- Beside it: the selected world's name, large, with its description below.
- Arrow keys move through the list. Hover, focus, click and the live preview
  work as now.
- On narrow screens the name and description go above the list.
- Resume, Settings and Credits stay at the bottom.

## Approaches considered

- **By the clock:** simple, but you can miss stages while out on deck.
- **By what you have seen (chosen):** more tuning, but the moments land.
- **At random:** varied, but loses the slow build.

## Not included

No jump scares, chase, death, timer, map marker or harbour. The far light
never gets closer.

## Checks

- `npm run build` passes.
- Play through with the debug clock: every stage is reached, all five things
  can be returned, the ending works, and entering again resets everything.
- Nobody disappears or appears while in view, including in a window.
- Screenshots of reflections from several seats: owners can be recognised.
- Menu at desktop, short-window and phone sizes, with mouse and keyboard.
