// The layout of the world and the sticks of one bay as JSON, for Blender.
import * as L from '../../src/scenes/woodpecker/layout.ts';
import { bay } from '../../src/scenes/woodpecker/lattice.ts';
process.stdout.write(JSON.stringify({ ...L, STEPS: L.steps(), LATTICE: bay() }));
