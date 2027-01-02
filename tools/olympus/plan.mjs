// The layout of the world as JSON, for Blender.
import * as L from '../../src/scenes/olympus/layout.ts';
process.stdout.write(JSON.stringify({ ...L, UP: L.SLABS.map((_, i) => L.slabUp(i)) }));
