# Dreamwalk 95: technical notes

How the game is built and how to extend it. For playing it, see the
[README](../README.md).

## Project layout

```
src/
  main.ts              entry: renderer, state machine (menu/play/pause), frame loop
  core/
    init.ts            disables colour management; INTERNAL_HEIGHT
    retro.ts           render target + upscale pass: the classic path (pixelation,
                       PS1 snap/dither, grain, fringe, vignette) and the combined
                       CRT/VHS path; per-scene PostFX
    player.ts          first-person controller over an abstract PlayerWorld;
                       swims wherever the world reports a `waterLevel`
    boxWorld.ts        collision world of boxes: floors, walls, ceilings, doors
    input.ts           shared keyboard / pointer-lock mouse state
    settings.ts        persisted user settings + change listeners
    noise.ts           seeded RNG, value noise, fBm
  scenes/
    types.ts           SceneDef / GameScene / SceneContext interfaces
    index.ts           the scene registry (SCENES list)
    shared/            kit for the architectural scenes: Builder (world-space
                       UVs, lamps baked into vertex colours), water (mirror,
                       caustics, underwater fog), streaked sky, particles
                       sunmap.ts (shadows baked once), ground.ts (height grid), loft.ts
                       (rounded bodies: robes), kit.ts (loads Blender models part by part)
    rooftop/           roof, stairwell, storeys, furniture, doors
    afterlife/         flooded arcades and lagoon
    lostwater/         temple lake
    aero/              lake park and glass city: polar ground plan (layout.ts),
                       sky-mirroring glass/enamel/tile shaders, leaf-card foliage,
                       camera-following grass, bubbles and butterflies
    antenna/           Salt Array: layout.ts holds the shape of a dish (bowl height,
                       walls, stairs, rails) that both the meshes and the
                       collision (world.ts) are made from; truck.ts has the
                       driving physics and chase camera
    horns/             Winter Station: loads the model from tools/horns (model.ts),
                       weathering, window rooms and fog (shading.ts), sea, sky and
                       snow, collision (world.ts), the lift
    hollow/            Mushroom Hollow: hunt.ts has the rules on their own; also
                       shading, plants, threads, traces, visor and lantern
    clearing/          The Clearing: the only side-view world. stage.ts (small
                       render target, layers, light), level.ts (all positions),
                       walker.ts (physics), fir.ts / scenery.ts / sprites.ts (art)
    reading/           Reading Room: layout.ts (floor plan), book.ts and poems.ts,
                       sky.ts (clouds, spheres), shelves, furniture, rocks
    helium/            Helium City: layout.ts (positions), ink.ts (the drawn look: one shader
                       and the mesh builder for it), city.ts, shade.ts (shadows), world.ts
                       (grid collision), craft.ts (flying), traffic.ts, helium.ts (fuel, gauge)
    steeples/          A Thousand Steeples: layout.ts (ridges and bell towers), build.ts
                       (places the models, collision, the man, the crowd, crows), look.ts (black-and-white shader)
    amber/             Amber Hills: layout.ts (heights, stones), look.ts (cel shader, painted
                       sky), land.ts (grass, tower, trees), horse.ts (gaits, riding), rider.ts
    moons/             Two Moons: layout.ts (lamps, rocks), look.ts (realistic stone,
                       snow, moons, fire), build.ts (palace, drum, robed figures)
    ferry/             Night Ferry: layout.ts (seats, windows, passengers), look.ts (lamps,
                       plastic, sea), prints.ts (signs, the board), build.ts (the ship),
                       story.ts (who goes, who returns, and when),
                       clues.ts (what there is to find, the ship's clock)
    drowned/           The Drowned Ring: layout.ts (positions), works.ts (the rules), look.ts
                       (light, materials, water, beams), plates.ts (photo textures), build.ts (ring, towers, lamps, reeds),
                       boat.ts (boat and ferryman), birds.ts
    spillway/          The Spillway: layout.ts (positions, angles along the wall), gates.ts (the rules),
                       look.ts (concrete, mist, falling water, the morning), build.ts, world.ts (collision)
    olympus/           Empty Olympus: layout.ts (positions), gods.ts (the rules: who has what, owl, lightning),
                       look.ts (gouache, sky from rendered clouds, gods in the clouds), build.ts, world.ts (where feet stand)
    rain/              The Rain Gate: layout.ts, bowls.ts (the rules), look.ts (mist, moss, wet stone, water),
                       gate.ts (the other weather through the ring), land.ts, build.ts
    woodpecker/        The Woodpecker: layout.ts, lattice.ts (the sticks of one bay), receiver.ts (the rules), look.ts
                       (fog, steel, concrete), build.ts, world.ts (collision), sounds.ts (static, tunes, knocking)
    pearls/            The Pearl Fishers: layout.ts (shore, depths, beds), dive.ts (the rules: breath, oysters), song.ts (the notes
                       and the clock), look.ts (oil paint), world.ts (collision, air under the dome), build.ts
    waiting/           What Is Waiting: layout.ts (hill, path), hours.ts (the rules: height and hour), look.ts (brushwork, light
                       of every hour), and the hill, the house, the walkers and the telescope
    graveyard/         the original moonlit graveyard
    cloudkeys/         keycaps (instanced, floating-route generator), the glass
                       hand (hand.ts: rig, camera-relative framing, press
                       animation, glass shader), sky and procedural puffy +
                       wispy clouds
  audio/
    engine.ts          AudioContext, buses, shared reverb, crossfading, volumes
    synth.ts           voices (FM, pads, bells, noise) and effects (chorus,
                       tape delay, generated reverb IR), voice limiter
    instruments.ts     drum kit, plucked strings, reed, flute, choir, water drops
    sfx.ts             splashes, strokes, footsteps, doors
    machines.ts        continuous sounds: truck engine, receiver hum
    hover.ts           continuous sounds: flying craft, gas filling a tank
    sequencer.ts       look-ahead 16th-note scheduler
    theory.ts          chord qualities, voicing, quantizing to chord tones
    titles.ts          random track-name generators
    presets/           soundtrack presets: vaporwave (Cloud Keys, menu), afterlife, lostWater,
                       darkAmbient (graveyard, incl. wind, owls, crows, creaks,
                       carillon), rooftop, aeroGardens, longBaseline (Salt Array),
                       winterStation, hollow, clearing, readingRoom, heliumCity,
                       steeples, amber, moons, ferry, drowned, spillway, olympus, rain, woodpecker, waiting, pearls,
                       common PieceBase
  ui/                  menu, pause, settings, transitions,
                       now-playing label, caption.ts (text a world wants you
                       to read), styles.css
```

## The glass hand

- **Model (`scenes/cloudkeys/handRig.ts`):** the WebXR Input Profiles
  "generic-hand" (MIT), loaded from `public/models/hand-right.glb`.
  - Its 25 WebXR joints are re-parented into finger chains at load time, so
    the rest and press poses are set with joint rotations: about 30° / 45° /
    20° of curl, the pinky curled more, the index reaching lowest, and the
    thumb tucked under the palm.
  - The model is normalised so the wrist is the origin, the fingers point
    along -Z, the back of the hand is +Y and the palm length is 1.
  - Its material is replaced with the glass shader, which is skinning-aware
    and uses a depth pre-pass. The cut wrist fades out.
  - The file is the original, uncompressed glTF (94 KB). Meshopt
    quantisation broke this skinned mesh, and the file is already tiny.
  - To use another rigged model, change `MODEL_URL` and the `JOINTS` name map.
- **Behaviour (`scenes/cloudkeys/hand.ts`):**
  - The whole rig is only ever moved, rotated and uniformly scaled.
  - Each frame its position is solved from the pose, so the index fingertip
    joint lands exactly on the key's top face.
  - During a press its on-screen height is measured from the joints and its
    scale is adjusted to cover about 40% of the screen height.
  - It only presses keys 10–15 m away inside the central 60% of the view.
  - The clouds draw first and never write depth (renderOrder 1), and the
    hand draws after them (50/51). Closer keys still hide the hand.
- **Viewer:** J or `?debug=hand` shows the hand alone on grey, with orbit
  controls, a rest → press slider and top / side / 3/4-back presets.

## The CRT/VHS look

The upscale shader (`core/retro.ts`) has a combined CRT/VHS pass that runs
whenever the scene's **TV effect** setting is above "off". It applies, in order:

1. Slight barrel curvature with rounded, darker corners.
2. A faint jitter band rolling up the screen, the odd wobbling line, and a
   head-switching noise strip at the bottom.
3. Composite-style colour bleed: the image is split into luma and chroma
   (YIQ), and only the chroma is smeared to the right.
4. Softness and a halo around bright areas.
5. Slightly desaturated highlights.
6. Scanlines sized to the screen height.
7. Animated luma grain, plus colour noise in the shadows.
8. A 1–2% brightness flicker and a strong vignette.

With the TV effect off, scenes use the classic path: the chosen pixel size, the
optional PS1 mode, grain and a vignette.

## Salt Array

- **One interior for eight dishes.** `AntennaWorld` moves every point into the
  nearest dish's own frame before testing it, and the interior model is moved
  to that dish too. To add a dish, add a line to `DISHES` in `layout.ts`.
- **Shadows are computed, not rendered.** `sunlit()` marches towards the sun.
  It is baked into the vertex colours and into a mask for the ground shader.
  The truck and hut shadows are ray-box tests in that shader.
- **Sound indoors:** the scene sends `indoors` to the soundtrack, which closes a
  low-pass filter. The hut's radio sends `tune`.

## Winter Station

- **Built in Blender.** The scripts in `tools/horns` model the station
  (`station.py`) and the shore (`terrain.py`), bake the light with Cycles and
  write everything the game loads. Don't edit the outputs by hand:
  `public/models/horns*` and `src/scenes/horns/plan.json`.
  - `sh tools/horns/build.sh` rebuilds everything, `draft` does so with rough
    light, and `geo` only updates shapes and collision, in seconds. It needs
    Blender 4.2, `cwebp`, and `npx` (for gltfpack).
  - After changing any shape, run at least `draft`: the light map only fits the
    model it was baked for. `build.sh` prints an `unwrap` code for the model and
    the light map, and the two must match.
- **One picture, three lights.** The light maps hold grey sky in red, warm lamps
  in green and red beacons in blue, each stored as `sqrt(value / range)`. The
  shader tints them separately, which is how the beacons can pulse and still
  light the snow. Thin and huge parts carry the same three values per vertex.
- **Collision comes from the same scripts.** `plan.json` has the boxes and the
  snow's heights. The inside of the big horn is computed from its profile.
- **Colours are linear in these shaders.** `develop()` converts them at the very
  end, unlike the other worlds, which work in display values throughout.
- **Windows are traced rooms.** The lit windows ray-trace a small box behind the
  glass. Only the watch room is real.
- **Sound:** the scene sends `indoors` as 0 outside, 1 in rooms, 2 in the horn.

## Mushroom Hollow

- **Built in Blender 5.2** by `tools/hollow`, which borrows its noise from
  `tools/horns/kit.py`. `sh tools/hollow/build.sh` rebuilds everything, `draft`
  is coarser and quick, and `geo` reuses the old light where the vertex counts
  still match. Don't edit `public/models/hollow.glb` or
  `src/scenes/hollow/plan.json` by hand.
- **Placed from a picture.** `plan.py` turns a pixel and a distance into a
  position, so the opening view keeps its composition.
- **Light per vertex:** sky, amber lamps and the mycelium's glow in R, G and B,
  each as `sqrt(value / range)`. The third stays dark until the ending.
- **The rules are in `hunt.ts`,** without any rendering: attention rises with the
  lantern and with running, falls when you are still in the dark or on stone, and
  a full second and a half at the top gets you caught.
- **Sound:** the scene sends `attention` (0 to 1), `indoors` and `woken`.

## The Clearing

- Drawn at about 320 x 180 with whole-number scaling and one fixed palette
  (`palette.ts`). All sprites and trees are made in code.
- The sunbeams in `light.ts` drive both the shader and the boughs, so what looks
  sunlit is what holds you.
- The `Player` is only there because `GameScene` needs one; `walker.ts` moves you.

## The Reading Room

- **Clouds:** `sh tools/reading/build.sh` (Blender 5.2, `cwebp`, `npx`) renders each one lit from
  the left, by the sky, and from the right, into R, G and B. The game mixes them
  for any hour of the day.
- **Poems:** each line in `poems.ts` can carry a change of weather. It stays when
  the book is closed.
- **Upright towers:** looking up or down shifts the lens instead of tipping the
  camera (`lens()`), so vertical lines stay vertical.

## Helium City

- **One shader draws everything.** Each face carries its size in metres, a kind
  (`K` in `ink.ts`) and a seed (`aFace`). From those the shader works out ink
  lines, panels and windows. Windows merge into larger dabs with distance.
- **The planet is bent in the vertex shader** (`BEND`); collision stays flat. `uHigh`
  follows the camera's height and changes both the colours and the curvature. Every
  new material here has to use `bent()`, and its mesh needs `frustumCulled = false`.
- **Shadows are one texture:** for each spot, the height below which it is dark
  (`shade.ts`). It is baked from the collision solids, so anything solid casts one.
- **Traffic lanes lift themselves** over whatever blocks them when they are built.
- **Fuel:** `thirst` in `craft.ts` is the use, `STATIONS` and `CLOUDS` in `layout.ts` the
  supply. With an empty tank a craft still glides slowly, so nobody gets stuck.
- **Sound:** the scene sends `height` (0 to 1), `full` and `garden`.

## A Thousand Steeples

- **Third person.** `Player` does the walking; `follow()` in `index.ts` then moves the
  camera behind the man and pulls it closer when stone is in the way.
- **Ridges and towers are data** in `layout.ts`; meshes and collision both come from it.
  A ridge whose `y0` and `y1` differ becomes stairs. Gaps are simply left out (up to
  about 1.8 m can be jumped).
- **Fog is the sky.** `air()` in `look.ts` colours both, so nothing has a visible end.
- **Falling** fades to where he last stood safely.
- **Shapes** come from `tools/steeples`: `gothic.py` (arches, tracery, pinnacles), `church.py`, `town.py`. The boxes you
  stand on are in `footing()` in `build.ts` and must match; both read `layout.ts`.
- **The court** (`COURT`) follows a reference photograph, seen best from the western ridge. `Crowd` lets twelve more
  people out of its doors for every bell.
- **Old print:** `post.photo` in `core/retro.ts` gives hard blacks, uneven development, scratches and dust.
- **Sound:** the scene sends `bells` (0 to 5); each adds a voice to the organ.

## Models from Blender

- **Where:** `tools/shared/sculpt.py` is the kit (tubes, lathes, skins, clay, baked shade); `tools/amber`,
  `tools/drowned`, `tools/steeples`, `tools/spillway`, `tools/olympus`, `tools/rain`, `tools/waiting`, `tools/woodpecker` and `tools/pearls` hold the models. All of it is code, in the game's own coordinates.
- **Build:** `sh tools/<world>/build.sh` (Blender 5.2, `npx`; under a minute each).
  They write `public/models/<world>.glb`. Commit the result: the site's build does not run Blender.
- **Loading:** `shared/kit.ts`. `kit.part('name')` returns a group that fills itself once the file is there; the
  world hands `kit.ready` to `loading`. A material called `k5s1` in Blender becomes surface 5, seed 1 in the shader.
- **Vertex colour:** paint in RGB, baked soft shade in A.

## Amber Hills

- **One height grid** (`shared/ground.ts`) feeds the mesh, the hooves and, as a texture,
  the grass shader, so nothing floats.
- **Grass travels with the camera.** Each tuft owns a spot in a repeating square, so the
  number of blades is constant. `uFeet` bends it away from whoever walks there.
- **The sky is painted once** into a 4096x2048 panorama; the tower fades into that same
  picture inside the cloud layer (`uCloud`), which is why its top cannot be seen.
- **Riding** lives in `Horse.update`, walking in `Player`; gliding is added on top in
  `index.ts`. When the horse is far off, `call()` places it 55 m away, out of view if possible.
- **Sound:** the scene sends `ride` (speed, height), `tune` (makes room for the pipe), `open`.

## Two Moons

- **Shadows** come from `shared/sunmap.ts`: the scene is rendered once from the sun into a
  depth texture. People are not in it; they get their own long shadows from `uWho`.
- **Light** is physically based and computed in linear space inside the shader; `film()` turns
  it into display values at the end. Nothing else in the project does this except Night Ferry.
- **Surfaces** each have a height in metres (`height()` in `look.ts`: carving, joints, rock,
  wind-blown snow, cloth) from which the normals come. Detail fades out with pixel size.
- **Depth first:** `depthFirst()` in `shared/real.ts` draws everything once as depth only, so
  the costly shader runs once per pixel. Its small offset is needed: without it, some cards
  show black blocks. A mesh that moves must not have such a twin.
- **The flame** lasts `LIFE` seconds outdoors, less when you run. Lit lamps restore it.
- **Sound:** the scene sends `light` (lamps, inside, end).

## Night Ferry

- **The story** is `Story` in `story.ts`: plain rules without imports, tested by `npm test`. It goes
  calm, absence, alone, glass, home, done. `tick()` returns events; `index.ts` shows them.
- **Nobody goes or returns in view:** `noticed()` says whether a place is near or in front of you. Each step
  also has a minimum time (`TIMES`), and a patience time for people you never looked at.
- **The passengers** are `SOULS` in `layout.ts`. `glass` is the seat where the windows still show them, and
  where their thing must go. Each owner of a thing sits under their own ceiling lamp, which flickers
  while you hold it, and only that owner looks at you.
- **Only in the glass:** those bodies are on layer 2, which only the window cameras see. For that pass
  `reflect()` also switches all lamps on. Their heads turn to where your eyes are in the mirror (`faces()`).
- **Lamps** are rectangles (`area()` in `look.ts`) that light things and also appear in shiny
  ones. `bakeTop()` stores the heights of seats and people seen from above, for soft shadow
  below them, and runs again whenever somebody goes.
- **Windows** are mirrors at night: `reflect()` draws the room once more per visible side, at half size
  (full size once somebody is to be recognised there).
- **Why you stay:** the clock runs from 04:07 to 04:24 and goes back (`CLOCK` in `clues.ts`). Seven things on board (`CLUES`)
  say why. `lure()` finds the nearest one you have not read, and the knocking comes from its direction.
- **The far light** is a direction (`FAR`), not a place, so it cannot get nearer. Only at the end does `uNear` grow it into a harbour.
- **The ship leans** by tilting sea and sky (`uLean`); the ship itself never moves.
- **Testing:** `__game.current.debug.skip(seconds)` runs the story on as if you looked away; `tickClock(s)` and `tickLand(s)` move the clock and the landing.
- **Sound:** the scene sends `ferry` (outdoors, distance to television and machine, how few are left, blackout, landing, where the next clue is) and `ferry-again`.

## The Drowned Ring

- **The rules** are `Works` in `works.ts`, without imports, tested by `npm test`: what is wrong with each lamp, which
  eye it woke, and the birds that sleep on one eye (their lamp scares them off first).
- **A little oil paint:** `post.oil` turns on `oiled()` in `core/retro.ts`: short strokes along the shapes (a Kuwahara filter stretched along
  the edges), lighter on one side. Nothing in it is fixed to the screen, not even the grain, or it would look like a dirty window
  when the view moves. 0.8 is meant to be just noticeable.
- **The view** is a long lens (20 degrees) from the side, widened on narrow screens. Holding a lamp pulls the camera
  back until the whole ring is in view.
- **Like a matte painting:** photographed concrete, plaster and bark (CC0, `public/textures`) on simple shapes, under
  one hard light from the left. Faces that miss it get only soft light. The machinery on the walls is a
  Blender picture, `drowned-panels.webp`: hard light in R, soft light in G, paint in B. The opening view (`START`) follows a reference picture: a low
  camera, and only one side of the ring in view. Keep it that way when you move things.
- **All light is one function**, `light()` in `look.ts`: a pool that stays, a weaker one that goes with the boat,
  four beams, four eyes, the open gate, and daylight (`uDay`).
- **Beams** turn only in the picture plane. `aim()` gives them depth from the eyes they are nearest to, so a
  beam that looks right also lands on the eye.
- **Duckweed** parts where the boat was: `stamp()` writes into a small texture that heals in 26 seconds.
- **The ferryman** is posed from the stroke (`q`, 0 to 1): the pole's foot stays planted while the boat moves on,
  and the arms are stretched between shoulder, elbow and grip.
- **The birds** sit at whatever still needs you. That is the only direction the world gives.
- **Testing:** `__game.current.debug.place(x, z)` moves the boat; `anglesFrom(i)` says where lamp i must point.
- **Sound:** the scene sends `ring` (eyes awake, beam resting on an eye, turning, open, day).

## The Spillway

- **The rules** are `Gates` in `gates.ts`, without imports, tested by `npm test`: what is wrong with each gate, wheels that
  creep back when you let go, the flood that ends with the third gate, and the lever that needs all four.
- **A round place drawn flat:** `tools/spillway/shaft.py` draws wall, pipe and walkway along a straight line and bends the
  result into a circle (`bend`). Positions along the wall are angles; `at()` and `facing()` in `layout.ts` turn them into places.
- **The opening view** follows a reference picture: walkway and pipe on the left, station and fall on the right.
- **The fall** is one cylinder (`curtain()`). `uFlow` thins it gate by gate; `uCut` is the height above which
  there is none left, so the last of it drops away from the top.
- **Behind it** the round gate shows the morning by direction only, so it stays endlessly far away.
- **The station's windows** glow from outside and are left out (`uIn`) while you are inside.
- **Meant to look photographed:** `look.ts` lights everything in linear light and exposes it like film (`expose`). Concrete and rusting
  paint are photographs with relief and gloss (`public/textures/spillway-*`; the `-relief` files hold the normal's x and y, and roughness in blue).
- **One light from above** (`SKY`) throws baked shadows (`SunMap`), and `shafts()` follows them through the mist.
- **The water** is drawn by how many seconds it has been falling, so it speeds up and stretches by itself. `water.ts` bakes a
  relief of falling water once (clots with hard fronts, foam, threads, folds). The sheet is metres thick: each ray walks into the
  relief, which is lit from above and shades itself. At the lip it is dark glass and turns white as `gTorn` grows,
  and `tornMaterial` lets loose pieces fall beside it.
- **Contact shade** (`post.contact`, `core/retro.ts`): darkens corners and seams, worked out from the depth of the picture. Water writes
  itself out of the picture's alpha, so what lies behind it is not drawn onto it. Worlds that use it get 2 edge samples, not 4, and at most 1200 lines.
- **Speed:** noise comes from a texture (`tDice`), and depth is laid down first, without the glass. About 15 ms a frame in a 2560 x 1440 window on an Apple laptop.
- **Testing:** `__game.current.debug.place(x, y, z, lookX, lookZ)` puts you anywhere; `gates` can be set by hand.
- **Sound:** the scene sends `spill` (flow, how near, inside, day, gates shut). After the lever there is nothing for a while.

## Empty Olympus

- **The rules** are `Gods`, `Owl` and `Storm` in `gods.ts`, without imports, tested by `npm test`.
- **The opening view** follows a painting: `COLUMNS` and the knoll were measured from it. A shifted projection (`lens()`, as in The
  Reading Room) keeps the columns upright while you look up.
- **Where feet stand:** `Field` in `world.ts` renders the models once from straight above and reads the heights back, one field
  below the roof and one on top of it. Rocks, steps and rubble are walkable exactly as modelled.
- **The clouds** are spheres grown on spheres, rendered by `tools/olympus/clouds.py` in three lights (sun from the left, open sky, sun
  from behind) into one picture's red, green and blue. `cloud()` colours them, so the same picture turns gold at the end.
- **The gods** are one model each, used twice: as a statue, and 92 times larger with `giantMaterial`, which fades into `sky()`.
- **State for shaders:** `uHome` (statue has its own back), `uGod` (risen), `uGlory` (how many are back).
- **Testing:** `__game.current.debug.teleport(x, z)`; `gods.state[i]` can be set to `lost`, `carried` or `home`, and `risen = 0.001` starts the stones.

## The Rain Gate

- One valley, two kinds of weather. `uRain` (1 rain, 0 quiet) drives light, fog, wetness, stream and rain.
- **The ring** (`gate.ts`) draws the scene a second time from the same eye in the other weather and shows it on the ring's disc. Only
  the disc's rectangle is drawn, and nothing when the ring is out of view. Crossing swaps the two states without a cut.
- Through the ring the weather changes, beside it it does not. The puzzle needs both.
- `glow()` in `look.ts` is the brightness of the mist at any point: the same function is sky, fog and what wet things mirror.
- `layout.ts` and `bowls.ts` have no imports, so Blender, the tests and the game share them.
- Rain is instanced streaks moved by an integrated distance, so it can slow down, hang as drops and fall upwards.

## The Woodpecker

- **One list of sticks, two uses:** `lattice.ts` describes one bay of steel. Blender turns it into a model, and the game draws the
  same sticks flat on cards for far away. The two change over by distance, so nothing gets thinner than a pixel and flickers.
- **Cards:** three along the wall and two across it per bay, mipmapped, with red for what carries, green for wires and blue for
  the screen. A little plain darkness is mixed in, which makes the wall a mass instead of a grid.
- **Shifted lens:** as in Empty Olympus; the sky shader has to know about the shift.
- **Fog is the light:** `sky(direction)` gives the colour of the air, and everything fades into exactly that colour.
- **The receiver** (`receiver.ts`, no imports, tested): far away a signal is strongest towards its place; within a few metres the
  way it hangs in the wire counts. It also keeps the clock of the wall, the tape and the wiping.
- **Collision** is made of boxes from `layout.ts`, which Blender reads too (`plan.mjs`). If you fall more than 5 m, you fade back to
  where you last stood.

## What Is Waiting

- One value, the hour, comes from the height you stand at (`hours.ts`, no imports, tested). `setHour` in `look.ts` turns it into
  sun or moon, sky, light and shade colours and lit windows.
- Every surface has a colour for light and one for shade; the border between them is dry-brush noise whose stroke size follows the
  distance (and the zoom of the telescope).
- The shadow map is drawn again only when the sun has moved a little. Walkers' shadows are worked out in the shader, as is the long
  shadow that climbs the hill after you.
- The distant ridges are heights in a 4096 x 7 texture made at start; the sky is drawn last, so covered pixels cost nothing.
- Hill and path come from `layout.ts`, which Blender also reads (`tools/waiting/plan.mjs`).
- On the building, collision works in angle and radius: terraces are rings, stairs are ramps between two angles.
- The end uses the same hill through a 0.62 degree lens; the hour then follows the height you look at.

## The Pearl Fishers

- **Paint:** every shader in `look.ts` adds up light (colours squared), and `finish` turns the sum into pigment: brown blacks, cream
  whites, little colour in between. One warm lamp from the front left with a baked shadow (`KEY`), cool sky in the shade, moon on the edges.
  The brush strokes come from the `oil` pass in `core/retro.ts`.
- **Noise:** `tGrain` packs four neighbouring random numbers in a texel, so smooth noise costs one look instead of four hashes.
- **Sky:** drawn last at the far plane, so that what is hidden costs nothing.
- **Clock:** the music sets `clock` in `song.ts` (audio time), the world reads it. Sixteen bars of song, five without. While she sings
  `uMoon` rises, the sea lights up and `Catch.tick` opens the oysters. Without sound the world keeps the same time by itself.
- **Breath:** 15 seconds. The deepest bed cannot be reached and left on that without a diving stone from the raft; a test checks it.
- **Second surface:** `World.waterLevel` answers differently under the sunken dome, where air is caught.
- **Looks while building:** `tools/pearls/build.sh --look leila land` renders pictures of the named parts; `--try leila veil` builds only
  those, in seconds, and leaves the game's file alone.

## Effect settings per scene

`SceneDef.effects` holds a scene's defaults: `sfx` (volume), `pixels` (0 full
resolution, 1 720 antialiased lines, 2 big 270-line pixels), `tv` (0 to 3) and
`retro` (everything on/off). Changes the player makes are stored per scene in
localStorage. `useSceneEffects()` in `core/settings.ts` switches them when a
scene is shown.

## How the music works

- **Engine** (`audio/engine.ts`): each piece writes into its own `Channel`, a
  dry and a reverb-send gain pair. A scene change creates the new piece and
  crossfades the two channels over 3 s. Music and SFX volume scale both the
  dry bus and the reverb send. The context starts on the first click, as
  browsers require.
- **Sequencer** (`audio/sequencer.ts`): a 25 ms JS timer schedules every
  16th note due in the next ~0.2 s on the sample-accurate audio clock, so
  timing never jitters.
- **Vaporwave preset**:
  - Pads are detuned saw and square oscillators through an LFO-swept
    low-pass filter and a chorus.
  - A 2-operator FM e-piano or bell plays sparse random-walk arpeggios.
  - A sub-bass sine follows the chord roots.
  - Chords (maj7, min9, add9, sus2…) come from hand-written progressions,
    with random substitutions, and change every 2–4 bars.
  - Every 24–40 bars the piece changes key, tempo and title.
  - Tape character comes from a slow detune wobble on all oscillators, a
    muffled top end and a vinyl crackle loop.
  - Key presses are quantized to the current chord.
- **Afterlife Resort** (`afterlife.ts`): slowed lounge jazz at 72 bpm with a
  drum machine, slap bass, electric piano stabs and a written reed tune.
- **Lost Water Sanctuary** (`lostWater.ts`): a constant 3/4 mallet pattern with
  choir, round bass, flute tune and water drops; no drums.
- **Rooftop** (`rooftop.ts`): trip-hop at 78 bpm. Picked guitar
  (Karplus-Strong), a driven, dusty break, deep bass and tremolo mandolin.
- **Aero Gardens** (`aeroGardens.ts`): atmospheric jungle at 168 bpm. A two-bar
  break is rendered once with an `OfflineAudioContext`, then sliced and
  re-ordered each bar (chops, rolls, pitched and reversed cuts). Sub bass, pads,
  glassy keys and a flute tune run over 8-bar sections. Popping a bubble plays a
  note of the current chord.
- **Winter Station** (`winterStation.ts`): no beat and no grid. Wind, a low D
  drone, slow bowed chords and a few felted piano notes, all in free time.
- **Mushroom Hollow** (`hollow.ts`): a drone and long, dark synth chords with no
  beat; now and then a faint arpeggio far away. The chords close up and grind as
  attention rises, and turn warm at the end.
- **The Clearing** (`clearing.ts`): fingerpicked guitar; music-box, flute and choir
  join as you climb.
- **The Reading Room** (`readingRoom.ts`): warm chords that drift into one another,
  with no keys or bells. Each line of a poem lets in one more soft note.
- Mushroom Hollow and The Reading Room are made of `swell()` in `synth.ts`: a long note with no audible start.
- **Helium City** (`heliumCity.ts`): slow analogue brass over a pedal note and a glassy
  echo figure, no beat. It opens up as you fly higher.
- **A Thousand Steeples** (`steeples.ts`): a distant organ in F minor. Each bell adds a
  voice, and the fifth turns it to major.
- **Amber Hills** (`amber.ts`): an estampie in D dorian, 6/8, on a wooden pipe
  (`pipe()` in `instruments.ts`) over a hurdy-gurdy drone and lute. A frame drum joins as you gallop.
- **Two Moons** (`moons.ts`): slow low chant in free time, one more voice as the lamps
  burn, and a pipe far away.
- **Night Ferry** (`ferry.ts`): two engine shafts slightly out of step, and over them one interleaved line (`audio/weave.ts`).
  Even steps belong to four instruments out of tune with each other, odd steps to the ship's sounds (steel, knocks, coughs, clicks, later
  breath, scrapes, a string, a heartbeat); no step has two. As people go, their piano and coughs leave gaps. When somebody vanishes the
  line stops for a gasp. At the landing only the instruments are left, in tune.
- **The Drowned Ring** (`drowned.ts`): one low note in a very large hall, drops, frogs and a far flute. Each
  eye adds voices; when the ring turns, stone rumbles and D minor opens into D major.
- **The Spillway** (`spillway.ts`): a roar that hides one low chord. The chord comes out as the water goes down; then silence,
  then a slow major one.
- **Empty Olympus** (`olympus.ts`): a slow half-time beat in triplets (deep drum, a clap in a huge hall, sistrum) under harp, strings and
  choir in A mixolydian, tuned in pure thirds and fifths (`pure`). The tune is the Seikilos epitaph, the oldest complete song we have. The scene
  sends `god` with an index; each adds its own layer.
- **The Rain Gate** (`rain.ts`): synthesised rain at three distances over a low drone in B, slow dark pads and far metal. In the quiet
  there is one thin tone, until three bowls with beating partials (B, F sharp, D sharp) stay and build a chord, which opens at the end.
- **The Woodpecker** (`woodpecker.ts`): slow swells like breathing, wind in five tuned wires, lamp hum, groaning steel, no beat. Each
  recording uncovers one more voice of a sad, warm chord. The static, the four tunes on one shared clock and the knocking are in
  the scene's `sounds.ts`.
- **The Pearl Fishers** (`pearls.ts`): Bizet's romance for a synthesised soprano (two saws through vowel filters, sliding between notes)
  over his rocking bass on a harp. Each pearl adds cor anglais, strings, flute or choir; at the end a tenor sings a sixth below.
- **What Is Waiting** (`waiting.ts`): a library cue in 5/4 (3+3+2+2): a walking analogue arpeggio with tape echo, a worn-tape flute
  and string machines. It thins out and darkens as you climb, crickets replace the birds, each star adds a bell line, and the whole
  tune returns at the end.
- **Nature** (`audio/nature.ts`): wind, waves, crickets, cicadas, bees, frogs and
  six bird songs, all synthesised. A piece creates one `Nature`, starts the parts
  that suit its place, and can `hush()` the animals: they go quiet when the
  mycelium notices you, and in The Reading Room they follow the hour and the rain.
- Afterlife, Lost Water, Rooftop and Aero Gardens follow a fixed form of 4-bar or 8-bar sections or 16-bar rounds that
  bring instruments in and out. Give a new world its own piece rather than new
  options for an existing one, or they will sound alike.
- **Dark ambient preset**:
  - A D drone sits under minor and diminished pads that change every 14–26 s.
  - Distant bells and wind play throughout, with owl and crow calls and
    creaks now and then.
  - Every few minutes a far-off carillon plays "Sons de Carrilhões".

## Add a new scene

1. Create `src/scenes/<name>/index.ts` exporting a `SceneDef`:
   ```ts
   export const myScene: SceneDef = {
     id: 'myscene', name: 'My Scene',
     effects: { pixels: 0, tv: 1 },                             // default effect settings
     create(ctx) {
       const scene = new THREE.Scene();
       const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 500);
       const player = new Player(camera, { groundHeight: () => 0, resolve: () => {} });
       return {
         scene, camera, player,
         post: { grain: 0, fringe: 0, vignette: 0.45, tv: 0 },
         music: 'cloudKeys',                                        // any preset id
         hint: 'WASD WALK',                                         // the controls, always on screen
         get goal() { return found ? '' : 'Find the door'; },       // optional: the mission, one quiet line top left; '' when done
         enter() { player.spawn(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, 0)); },
         update(dt, time, active) { player.update(dt, active); },
       };
     },
   };
   ```
2. Add it to the `SCENES` list in `src/scenes/index.ts`. The menu,
   its live preview and music switching pick it up automatically.

## Add a new soundtrack preset

- **A variation of the vaporwave generator:** make a new `VaporOptions`
  object (tempo range, progressions, keys, arp density, crackle…) and
  register `vaporwave(MY_OPTIONS)` in `src/audio/presets/index.ts`.
- **Something new:** write a class extending `PieceBase`
  (`audio/presets/common.ts`) and route audio into `this.ch.dry` and
  `this.ch.wet`. Use `this.later()` for timers, or a `Sequencer` for
  grid-based music, and `keep()` for long-lived nodes so they are cleaned up.
  Call `this.engine.onNowPlaying(title)` when the piece starts. Optionally,
  implement `trigger(event, data)` to react to scene events. Then register
  a factory in `PRESETS` and use its id as a scene's `music`.

## Debugging

- **H** (Cloud Keys): the glass hand presses the nearest visible key now.
- **J**, or `?debug=hand` in the address: the glass hand alone, with orbit
  controls and a pose slider.

`window.__game` exposes the built scenes, the renderer, the audio engine,
`current` (with `current.debug` for Cloud Keys internals), `state`, and
the menu functions (`openPause()`, `openMenu()`, `openSettings()`).
