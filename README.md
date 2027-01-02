# Dreamwalk 95

Twenty-three small, strange places to wander through in your browser, made to look
and sound like half-remembered 90s games. Most have no goals,
and nothing can hurt you for long.

![Moving through the main menu: the worlds play live behind the list](docs/menu.gif)

## Play

You need [Node.js](https://nodejs.org) 20.19+ or 22.12+ and a browser with WebGL 2.

```bash
npm install
npm run dev
```

Open the printed address (usually <http://localhost:5173>) and pick a world.
Sound starts with your first click or key press.

## The worlds

| World | What's there |
|---|---|
| **Rooftop** | A snowy concrete roof in thick fog. The door to the stairwell isn't locked, and there are three storeys below. |
| **Afterlife Resort** | A flooded avenue of arches under a burning violet sky, leading to a lagoon. Swim and dive. |
| **Lost Water Sanctuary** | A stepped temple in a midnight-blue lake, lit by orange coral. Swim and dive; there is more than one way in. |
| **Graveyard** | A moonlit hilltop of graves, with wind in the firs and a bell tower far off. |
| **Aero Gardens** | A round blue lake in a bright green park, with glass towers behind. Swim, walk the shore, and pop the bubbles: they ring in tune. |
| **Cloud Keys** | Giant keycaps adrift in the sky. Each one plays a note, and a glass hand plays along. |
| **Salt Array** | Eight colossal orange radio dishes on a white salt plain. Drive the truck from one to the next, climb the stairs inside, and walk around in the bowl. |
| **Winter Station** | Two giant horns over a black, freezing sea. Climb to the roof, ride the lift up into the big horn, or find the lever that sounds it. |
| **Mushroom Hollow** | A village of giant mushrooms in a wet, foggy forest. Your lantern shows what a lost expedition left behind, and shows you to something else. Stand still in the dark, or on stone, and it loses interest. |
| **The Clearing** | A side-on climb in pixel art. Wake up in the grass, climb through three rows of firs, and lie down again at the top. Boughs in the sun hold; those in the shade give way slowly. |
| **Helium City** | A city all the way round a small planet, drawn in ink. Walk among the saucer towers, then fly the car or the saucer up until the ground curves away. They run on helium: fill up inside the ring of a pump tower, or in the glowing clouds out in space. There is a garden under glass. |
| **A Thousand Steeples** | An old black-and-white photograph you can walk into. A man in a hat, the snowy ridges of a cathedral, and a city of spires in the fog. Ring the five bells and see what the fog does, and who comes out into the court below. |
| **Amber Hills** | Golden grass, a horse, and a tower with its top in the clouds. Play your pipe to five standing stones and the tower lets you in. The quickest way down is to jump and spread your cloak. |
| **Two Moons** | A white palace beside a frozen plain. Take a flame from the golden hall and carry it from lamp to lamp to the dark drum before the wind blows it out. |
| **Night Ferry** | Four in the morning on an almost empty ship between two islands. Somebody is asleep in your seat, a television plays to nobody, and out on deck there is black water and one light far away. You land at 04:25, but the clock keeps going back to 04:07. Search the ship for the reason, notice who is missing, and bring everyone back. |
| **The Drowned Ring** | A small painted boat on green water, and something enormous asleep in the dark. Four old lamps stand in the swamp, each with something wrong with it. Follow the white birds, and wake the ring's four eyes. |
| **The Spillway** | You keep a waterfall as old as anyone remembers, in a concrete shaft without an end. It can be turned off. Shut the four gates on the great pipe, pull the lever in the station, and see what it was hiding. |
| **Empty Olympus** | A hall for twelve gods, open to the clouds, and nobody in it. You weigh little here. Five of them have left something behind: catch the sandals, outwait the owl, and bring each thing back to its statue. Whoever has theirs again rises among the clouds and joins the music. |
| **The Rain Gate** | A green valley where it has always rained, and a stone ring across the stream. Walk through it and the rain has stopped. Three stone bowls want to be heard: they need rain to fill, and quiet to sound. |
| **The Woodpecker** | A radar wall a kilometre long still knocks ten times a second, though nobody is left to listen. Four old recordings hang in its wires. Find them by ear, with your own body as the antenna, and get under concrete when the lamps go down. |
| **What Is Waiting** | A path up a green hill to an observatory, and somebody with a dog always a little ahead of you. The hour goes by how high you stand: afternoon below, stars at the top. Three lenses lie beside the path, and each shines only at its own hour. |
| **The Pearl Fishers** | An old painting of an opera stage in 1886, moonlight and varnish, that you can walk and swim in. Leïla sings on her rock to keep the divers safe. While she does, the clouds part and the oysters open; when she draws breath it is dark below. Bring five pearls to the shell on the beach. |
| **The Reading Room** | Your life's work is finished. Close it, find its place on the shelf, then take down a book of poems and sit. The sky follows what you read. |

Each world has its own soundtrack, composed live while you play, so it never
repeats exactly.

Each world also has its own address, such as `/#aero` or `/#rooftop`. Bookmark
or share the page while you're in a world and the link opens straight into it.

## Controls

| Key | Action |
|---|---|
| **W A S D** + mouse | move and look |
| **Shift** | go faster |
| **Space** | jump, or swim up (no jumping on the Rooftop) |
| **C** | dive |
| In the truck | **W A S D** drive, **Shift** faster, **Space** handbrake, mouse looks around |
| In Helium City | mouse steers, **W A S D** fly, **Space** up, **C** down, **Shift** faster, **E** get in or out, **R** calls your craft to you |
| In A Thousand Steeples | **W A S D** walk, mouse looks around him, **Shift** run, **Space** jump, **E** ring a bell |
| In Amber Hills | **W A S D** ride or walk, **Shift** gallop, **Space** jump, hold it in the air to glide, **E** play the pipe, get on or off, **R** whistle for the horse |
| In Two Moons | **W A S D** walk, **Shift** run (the flame burns faster), **E** take the light or light a lamp |
| On the Night Ferry | **W A S D** walk, **Shift** hurry, **E** use a door or the machine, sit down, pick something up or put it on a seat |
| In The Drowned Ring | **A D** pole the boat, **W S** to the far or near side, **Shift** harder, **E** use; at a lamp **A D** turn it and **E** lets go |
| In The Spillway | **W A S D** walk, mouse looks, **Shift** run, **E** use; hold **E** to turn a wheel |
| In Empty Olympus | **W A S D** walk, **Shift** run, **Space** jump (again in the air once you have the sandals), **E** take or give back |
| In The Rain Gate | **W A S D** walk, **Shift** run, **E** turn, lift, set down or strike a bowl |
| In The Woodpecker | **W A S D** walk, mouse turns you (and the antenna), **Shift** run, hold **E** to record, **E** at the desk |
| In What Is Waiting | **W A S D** walk, **Shift** run, **E** use; at the telescope, mouse or **W A S D** turn it and **E** steps back |
| In The Pearl Fishers | **W A S D** walk and swim, **Shift** faster (costs breath), **C** down, **Space** up or jump, **E** take, lay down, let go of a diving stone |
| **E** | open or close a door; get in or out of the truck; press a key in Cloud Keys; read, take a book, sit or lie down in the newest three |
| **F** | lantern on or off in Mushroom Hollow |
| In The Clearing | **A D** move, **Space** jump (hold for higher), **S** drop through a bough, **W** step between rows of trees where an arrow shows |
| While reading | **Space** or click for the next line, **A** or right click to go back, **E** to close, **W** to stand up |
| **M** | mute |
| **P** | PS1 mode: wobbly vertices and dithered colours |
| **Esc** | pause, change world, settings |

To climb out of the water, swim against a low edge. Settings has volume, mouse
sensitivity and inverted look for the whole game. Sound effects volume, pixel
size, the old-TV effect and the retro switch are separate for each world.

## How it's made

TypeScript, [three.js](https://threejs.org) and the Web Audio API. Textures,
buildings, music and sound effects are all generated in code when the game
runs. There are three exceptions. The glass hand is an imported model (MIT licence,
see [CREDITS.md](CREDITS.md)). Winter Station, Mushroom Hollow, the clouds and
the reader in the Reading Room, and the models of Amber Hills, The Drowned Ring, A Thousand
Steeples, The Spillway, What Is Waiting, Empty Olympus, The Rain Gate, The Woodpecker and The Pearl Fishers are built ahead of time by our own [Blender](https://www.blender.org) scripts in `tools/`. The Drowned Ring, The Spillway, The Rain Gate and The Woodpecker use photographed surfaces, and The Spillway one photographed morning, from
[Poly Haven](https://polyhaven.com) (CC0).

| Command | What it does |
|---|---|
| `npm run dev` | development server with live reload |
| `npm test` | check the rules of the worlds that have some (Night Ferry, The Drowned Ring, The Spillway and the five after it), and the woven music |
| `npm run build` | type-check and build into `dist/` |
| `npm run preview` | serve that build locally |

### Deploying to Cloudflare

The game is a static site; `wrangler.jsonc` tells Cloudflare to serve `dist/`.
In the Worker's build settings use:

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`

`name` in `wrangler.jsonc` should be the name of your Worker.

[docs/TECHNICAL.md](docs/TECHNICAL.md) covers the code layout, the rendering
and music systems, debug keys, and how to add a world or a soundtrack.
