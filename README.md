# Dreamwalk 95

Five small, strange places to wander through in your browser, made to look
and sound like half-remembered 90s games. There are no enemies and no goals:
walk, swim, open doors, listen.

![The main menu: a list of five worlds, with the selected one playing live behind it](docs/menu.png)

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
| **Cloud Keys** | Giant keycaps adrift in the sky. Each one plays a note, and a glass hand plays along. |

Each world has its own soundtrack, composed live while you play, so it never
repeats exactly.

## Controls

| Key | Action |
|---|---|
| **W A S D** + mouse | move and look |
| **Shift** | go faster |
| **Space** | jump, or swim up (no jumping on the Rooftop) |
| **C** | dive |
| **E** | open or close a door; press a key in Cloud Keys |
| **M** | mute |
| **P** | PS1 mode: wobbly vertices and dithered colours |
| **Esc** | pause, change world, settings |

To climb out of the water, swim against a low edge. Settings has volume, mouse
sensitivity, inverted look, the strength of the old-TV effect, and a switch to
turn off all retro effects.

## How it's made

TypeScript, [three.js](https://threejs.org) and the Web Audio API. Textures,
buildings, music and sound effects are all generated in code when the game
runs. The one exception is the glass hand, an imported model (MIT licence, see
[CREDITS.md](CREDITS.md)).

| Command | What it does |
|---|---|
| `npm run dev` | development server with live reload |
| `npm run build` | type-check and build into `dist/` |
| `npm run preview` | serve that build locally |

[docs/TECHNICAL.md](docs/TECHNICAL.md) covers the code layout, the rendering
and music systems, debug keys, and how to add a world or a soundtrack.
# Dreamwalk95
