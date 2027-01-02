// The layout of the world as JSON, for Blender, with the height of the sand where things stand.
import * as L from '../../src/scenes/pearls/layout.ts';
const g = ([x, z]) => L.ground(x, z);
process.stdout.write(JSON.stringify({ ...L, PALM_Y: L.PALMS.map(g), FISHER_Y: L.FISHERS.map(g), ROCK_Y: L.ground(L.LEILA.x, L.LEILA.z), CAPE_Y: L.ground(-13, -74), ARCH_Y: L.ground(L.ARCH.x, L.ARCH.z) }));
