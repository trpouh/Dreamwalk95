import * as THREE from 'three';

// Work directly in display colour values, like an old fixed-function pipeline:
// no colour-space conversions anywhere. This must run before any THREE.Color
// is constructed, which is why main.ts imports this module first.
THREE.ColorManagement.enabled = false;

/** Internal render height in retro mode. Width follows the window aspect ratio. */
export const INTERNAL_HEIGHT = 270;
