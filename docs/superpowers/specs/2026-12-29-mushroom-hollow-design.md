# Mushroom Hollow: design

The first of three new worlds. The Reading Room and The Clearing follow, each
with its own design. "Mushroom Hollow" is a working name; the id is `hollow`.

Items marked *(my call)* were not asked for or confirmed by the owner. They are
proposals to check while reading.

## Intent

The owner gave a picture and one sentence: "like in an alien world trying to
discover something but not get caught by an unknown power, maybe the mycel".
Above all: **"preserve the details and the artstyle!!"**

Success: the first view is recognisably the picture, it holds up as you walk
into it, and you feel curious and watched.

### Goals

- The opening view matches the picture in composition, colour, light and detail.
- A discovery that takes about 10 to 15 minutes, driven by one tension: the
  lantern shows you things, and it gives you away.
- Being caught is eerie and has consequences, but costs little.

### Non-goals

- No combat, health, score, inventory, map or saved progress.
- No changes to how the other worlds look or play.

### Anti-goals

- A simplified, low-poly take on the picture.
- Jump scares or gore.
- A stealth game that punishes. Nobody should have to repeat ten minutes.

## The picture

Source, for reference only: `Bildschirmfoto 2026-12-29 um 00.03.45.png` in the
owner's screenshots folder. It is someone else's artwork, so it is never
committed, shipped or used as a texture. Colours may be sampled from it.

What must survive:

- **Air:** thick grey-green fog, brightest at the top centre. Conifers fade
  through at least three depths. Slow white motes and fine rain.
- **Great mushroom:** a huge dark dome, with a second broad cap below and in
  front of it, on a trunk with buttress roots. Between the roots, tall pointed
  arches glow amber.
- **Village:** two free-standing mushrooms to its left, one near and one small
  and far. One lower right with a lit balcony and two lamps. One higher right
  on a stone arcade.
- **Caps:** rings of shingles, mossy at the rim and catching amber light near
  the top. Lit gills fan out underneath, over a row of small bright windows.
  Roots and tendrils hang from the undersides.
- **Ground:** a slope of rounded moss cushions, yellow-green where light
  catches them and nearly black between. Tiny pale mushrooms and stems.
- **Frame:** a dark bark trunk at the right edge, fir boughs at the left.
- **Figures:** two people with round helmets and amber lanterns on a ridge
  path, lower left. The lanterns light the ground at their feet.
- **Contrast:** amber is the only warm colour, and it is rare.

## What you do

### Arrival

You start where the picture was "taken" from: at the foot of the moss slope,
behind and to the right of the nearer figure. The figures and the ridge path are
ahead on the left, the village ahead in the centre and right. Where this document
and the picture disagree about the opening view, the picture wins. You wear the same
helmet: a faint curved rim and a little breath mist at the edge of the view
*(my call)*. You carry a lantern, switched off.

The two figures stand still. Up close, they are empty suits held upright by
threads, and their lanterns are glowing fungus. They are the first sign of what
happened to the expedition *(my call)*.

### The lantern

**F** switches it on and off. The amber light reaches about 9 m. It reveals
**traces** of the lost expedition. The objects themselves (tent, stakes, helmets)
are always there and serve as landmarks; the glowing marks on them, and the
prompt to read them, appear only in lantern light *(my call)*.

### The mycelium

It has an attention level from 0 to 1. You see it instead of reading it on a
meter: pale blue-green threads grow through the moss towards you, and their
distance is the warning. At 0 they are out of sight; at 1 they reach your feet.

| What you do | Attention |
|---|---|
| Lantern on | rises, full in about 25 s |
| Running | rises, full in about 20 s |
| Walking with the lantern off | holds steady |
| Standing still with the lantern off | falls, empty in about 12 s |
| On stone, or in the balcony house, lantern off | falls, even while walking |
| On stone, or in the balcony house, lantern on | holds steady |

On stone the threads stop at the edge and can't catch you. In the hall, attention
is switched off altogether, so nothing can interrupt the ending *(my call)*.
Elsewhere, rises add up. These numbers are starting points, to be tuned by playing.

Stones, steps and the houses' floors are islands of safety, placed so that
routes between traces cross two or three of them. As attention rises, the music
thins, a low pulse comes in and your breathing gets louder.

### Being caught

If attention stays at 1 for 1.5 s off stone, threads close over the visor and the
screen fades to black. You wake at the starting point with attention at 0
and all found traces kept. A new mushroom, as tall as a person and with a lamp
glowing inside its cap, stands where you were caught. It stays until you leave
the world. Up to eight are kept; after that the oldest is reused.

### The traces

Five, in any order. Each is a small physical scene with one or two sentences of
text, revealed by the lantern and read with **E** *(my call, wording can change)*:

1. **The camp** below the ridge: a folded tent and six cups. "Day 3. The lights
   in the caps come on when we talk. We have started talking more."
2. **The measuring stakes** among the moss cushions: "It grew 4 m overnight,
   towards the lamp. Not towards us. Towards the lamp."
3. **The near mushroom's trunk**, with scratched tally marks: "Ines sat in the
   dark for an hour. It came right up to Ines and stopped."
4. **The small house**, reached by stairs to the lit balcony: a table laid for
   six, long overgrown. "Someone built these for guests."
5. **The arcade** at the upper right: six helmets in a row, placed with care.
   "It isn't hunting. It wants to know who we are."

The trace texts use no pronouns for Ines, as none are given.

### The discovery

The glowing arches of the great mushroom are closed by a curtain of threads.
Once any three traces are read, it parts. Inside is one tall hall: gills
overhead like a vaulted ceiling, a stone rim around a floor of living threads,
and an empty place in the middle.

The prompt there is **[F] PUT OUT THE LANTERN**. If it is already out, stand still.
Threads rise around you and stop. Light runs outwards through the gills, then
across every cap in the village, and the outlines of the six walkers appear in
the threads for a few seconds. One line of text: "It remembers everyone who came."

So the unknown power was never hunting: it keeps people from being forgotten,
and the lantern was hurting it *(my call: this is the answer to the mystery)*.

Afterwards the village stays lit, nothing can catch you, and threads light up
under your steps. You can wander for as long as you like. Entering the world
again from the menu starts over, as in the other worlds.

## The place

About 150 x 130 m of walkable ground *(my call)*, dense rather than large.

```
   N         fog, conifers
   ^                        [GREAT MUSHROOM]     [arcade, 5]
                      (hall behind the arches)
          [small far]
                [near mushroom, 3]     [balcony house, 4]
   ravine  ridge path
              fig.2        stones, stakes (2)
   camp (1)                    moss slope           big trunk
         fig.1
                     START (looking north)
```

Edges are closed by dense trees, steep moss banks and the ravine left of the
ridge, not by invisible walls in the open. Enterable: the hall and the balcony
house. The other mushrooms have closed, lit windows.

## Approaches considered

| | Trade-off |
|---|---|
| A. Everything in code at run time | Small and quick to change; moss, gills and shingles would be simplified |
| **B. Modelled and lit in Blender (chosen by the owner)** | Closest to the picture; slower to build, larger download |
| C. The picture itself as a backdrop | Exact from one spot only, and it is someone else's artwork |

B was chosen because keeping the details and the art style matters most.

## How it is built

- **Scripts** in `tools/hollow`, following `tools/horns`: Python builds the
  models and terrain, Cycles bakes the light, and the outputs are a compressed
  model, light maps and a `plan.json` with collision and ground heights. The
  mesh kit is shared with `tools/horns`, not copied.
- **Blender version:** 5.2.6 is installed, while `tools/horns` was written for
  4.2. Its compositor denoising step in particular may not run on 5.x. The new
  scripts must work on 5.2.6. `tools/horns` must still produce its outputs if the
  shared kit moves, but it is not migrated here.
- **Light maps** hold three separate layers, as in Winter Station: grey-green
  sky, amber lamps, and mycelium glow. The third is off at first, stirs with
  attention and floods the village at the end.
- **Plants** are modelled in Blender and rendered to textures: fir boughs, moss
  tufts, ferns. Near trees are real branches, far ones are flat images in fog.
  Moss cushions are solid shapes with a fuzzy layer of tufts near the camera.
- **Threads** are drawn at run time. They follow the ground, avoid stone and
  start at the nearest mushroom.
- **Game code** in `src/scenes/hollow/`, split like the other worlds: model
  loading, shading, collision, threads and attention, traces, air. Attention and
  progress are plain logic with no rendering, so they can be checked on their own.
- **Text:** a small caption line in the existing HUD style, written so the
  Reading Room can use it too.
- **Picture settings:** full resolution, TV effect off, light grain and bloom.
- **In the menu**, the world plays as a preview: attention stays at 0.

### Sound

Its own soundtrack preset, `hollow`: slow, damp and wooden, with low reeds,
soft mallets and long gaps, unlike Winter Station's bowed chords. It reacts to
attention, being caught, being indoors and the ending. Effects: moss and stone
footsteps, lantern click, threads creeping, breath in the helmet, rain on leaves.

### Limits

- Download for this world: aim for 8 MB.
- Frame rate: aim for Winter Station's on the same machine and window size, and
  never below a steady 60 at 1920 x 1080 on the owner's Mac.
- If these conflict with the picture's detail, the download grows first, up to
  20 MB. Detail far from the camera goes next. The opening view goes last *(my call)*.
- The menu must not freeze while it loads; use the same staged loading as
  Winter Station.
- No new runtime dependencies.

### Existing text to change

- README: "There are no enemies and no goals" becomes untrue. Proposed: "Most
  have no goals, and nothing can hurt you for long." World count, table and
  controls (**F**) need updating too.
- `docs/TECHNICAL.md`: a section on this world. Pause window: the **F** key.

## Checking it

1. A capture of the opening view beside the picture, compared against the list
   in "The picture". The owner judges the likeness **before** the mechanics are
   finished, because the look matters most and is the most expensive to change.
2. Play through: all five traces, the ending, being caught on moss, being safe
   on stone, being caught nine times, leaving and re-entering.
3. Every trace and stone can be reached, and you can't leave the map or get stuck.
4. `npm run build` passes, the other worlds still load, and the limits above hold.

## Left to the builder

Exact dimensions and positions, polygon and texture budgets within the download
limit, shader techniques, the thread growth method, tuning of the attention
numbers, the music's notes, and the names of files and functions.
