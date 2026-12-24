# Dreamwalk 95

Eight small, strange places to wander through in your browser, made to look
and sound like half-remembered 90s games. There are no enemies and no goals.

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
| **E** | open or close a door; get in or out of the truck; press a key in Cloud Keys |
| **M** | mute |
| **P** | PS1 mode: wobbly vertices and dithered colours |
| **Esc** | pause, change world, settings |

To climb out of the water, swim against a low edge. Settings has volume, mouse
sensitivity and inverted look for the whole game. Sound effects volume, pixel
size, the old-TV effect and the retro switch are separate for each world.

## How it's made

TypeScript, [three.js](https://threejs.org) and the Web Audio API. Textures,
buildings, music and sound effects are all generated in code when the game
runs. There are two exceptions: the glass hand is an imported model (MIT licence,
see [CREDITS.md](CREDITS.md)), and the Winter Station is built and lit ahead of
time by our own [Blender](https://www.blender.org) scripts in `tools/horns`.

| Command | What it does |
|---|---|
| `npm run dev` | development server with live reload |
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
