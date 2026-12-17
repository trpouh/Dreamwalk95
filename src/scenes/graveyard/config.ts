import '../../core/init';
import * as THREE from 'three';

/**
 * World layout constants. Coordinates are metres; +Y is up, the player starts
 * in the south (+Z) looking north (-Z) toward the hill and the moon.
 */

/** The hill: a flat-topped mound whose front/left side is a retaining wall. */
export const HILL = {
  cx: 30,
  cz: -40,
  /** Radius of the flat top / inner edge of the wall. */
  rTop: 18,
  /** Height of the plateau. */
  hTop: 12,
  /** Walled sector, as atan2(dz, dx) angles around the hill centre (degrees). */
  wallFrom: 70,
  wallTo: 235,
  /** Wall thickness outward from rTop and how far the cap overhangs inward. */
  wallOut: 2.5,
  wallIn: 1.0,
  /** Height of the parapet lip above the plateau. */
  capLift: 0.6,
};

/** Centre and radii of the clearing; the forest grows outside this ellipse. */
export const CLEARING = { cx: 20, cz: -25, rx: 70, rz: 75 };

/** Player is kept inside this many "clearing radii" (forest edge wall). */
export const BOUNDS_ELLIPSE = 1.28;

/** Wrought-iron graveyard fence runs along this Z with a gate at GATE_X. */
export const FENCE_Z = 8;
export const FENCE_X0 = -75;
export const FENCE_X1 = 105;
export const GATE_X = 20;
export const GATE_HALF = 2.2;

export const START = new THREE.Vector3(20, 0, 26);

/** Where the dead tree stands on the plateau. */
export const DEAD_TREE = new THREE.Vector2(28, -40);
export const CROSS_POS = new THREE.Vector2(22, -28);

/** Moon direction: behind the hilltop as seen from the start point. */
export const MOON_ELEVATION_DEG = 13.5;
export const MOON_DIR = (() => {
  const h = new THREE.Vector2(DEAD_TREE.x - START.x, DEAD_TREE.y - START.z).normalize();
  const el = THREE.MathUtils.degToRad(MOON_ELEVATION_DEG);
  return new THREE.Vector3(h.x * Math.cos(el), Math.sin(el), h.y * Math.cos(el)).normalize();
})();

/** Palette. */
export const COLORS = {
  fog: new THREE.Color(0x2a2045),
  skyZenith: new THREE.Color(0x120b2a),
  skyMid: new THREE.Color(0x261a4c),
  skyHorizon: new THREE.Color(0x2a2045),
  moonGlow: new THREE.Color(0xb8a6ff),
  cloudDark: new THREE.Color(0x2c2350),
  cloudLit: new THREE.Color(0xc9b8f0),
  ambient: new THREE.Color(0x5a4c9a),
  moonLight: new THREE.Color(0xd8dcff),
};

export const FOG_DENSITY = 0.0165;
