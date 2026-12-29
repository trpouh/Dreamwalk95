import * as THREE from 'three';

/**
 * The fixed palette. Pictures never hold colours: each pixel is a material and
 * a tone (0..15), and this table says what that looks like in the shade, in the
 * green upper part of a sunbeam, and in full gold light.
 */

export const enum Mat { Near = 0, Teal, Mid, Deep, Black, Grass, Mist, Bark, Kid, Props, Floor, Glow }
const COUNT = 12;

type Ramp = string; // up to 16 hex colours; the last one repeats
const RAMPS: Record<number, [shade: Ramp, green: Ramp, gold: Ramp]> = {
  [Mat.Near]: [
    '0c181b 142726 142726 1b322b 1b322b 1b322b 244133 244133 244133 2f4b37 2f4b37 45633d 45633d 618044 618044 7f9a4c',
    '142726 1b322b 1b322b 25472f 25472f 25472f 2f4b37 2f4b37 45633d 45633d 45633d 618044 618044 7a9a48 7a9a48 98a951',
    '31442d 3b4c32 3b4c32 3b4c32 5f6f3c 5f6f3c 5f6f3c 939846 939846 939846 a8a54d a8a54d beb25b beb25b d3c16d e8d892',
  ],
  [Mat.Teal]: [
    '0c181b 0c181b 142726 142726 1b322b 1b322b 1b322b 1b322b 244133 244133 244133 2f4b37 2f4b37 2f4b37 3b4c32 45633d',
    '142726 142726 1b322b 1b322b 25472f 25472f 25472f 25472f 2f4b37 2f4b37 3b4c32 45633d 45633d 45633d 618044 618044',
    '25472f 31442d 3b4c32 3b4c32 3b4c32 5f6f3c 5f6f3c 5f6f3c 5f6f3c 7a8a44 939846 939846 a8a54d a8a54d beb25b d3c16d',
  ],
  [Mat.Mid]: [
    '0c181b 0c181b 0c181b 101d1c 142726 142726 142726 142726 1b322b 1b322b 1b322b 1b322b 244133 244133 244133 2f4b37',
    '1b322b 1b322b 1b322b 25472f 25472f 25472f 25472f 25472f 25472f 25472f 2f4b37 2f4b37 3b4c32 3b4c32 45633d 45633d',
    '3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 4a5e3d 4a5e3d 5f6f3c 5f6f3c 5f6f3c 7a8a44 7a8a44 939846 a8a54d',
  ],
  [Mat.Deep]: [
    '0c181b 0c181b 0c181b 0c181b 101d1c 101d1c 142726 142726 142726 142726 142726 142726 1b322b 1b322b 1b322b 1b322b',
    '25472f 25472f 25472f 25472f 25472f 25472f 25472f 25472f 25472f 25472f 25472f 25472f 2f4b37 2f4b37 2f4b37 2f4b37',
    '3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 3b4c32 4a5e3d 4a5e3d 5f6f3c 5f6f3c 5f6f3c 7a8a44',
  ],
  // near firs against the light: silhouettes, with sun only on the tips (tones 12+)
  [Mat.Black]: [
    '0a1415 0a1415 0a1415 0a1415 101d1c 101d1c 101d1c 101d1c 142726 142726 1b322b 244133 618044 98a951 bcc869 dfe28c',
    '0a1415 0a1415 0a1415 0a1415 101d1c 101d1c 101d1c 101d1c 142726 142726 1b322b 244133 618044 98a951 c8d070 dfe28c',
    '0a1415 0a1415 0a1415 0a1415 101d1c 101d1c 101d1c 101d1c 142726 142726 1b322b 244133 98a951 bcc869 dfe28c fbf3aa',
  ],
  [Mat.Grass]: Array(3).fill('142726 1b322b 244133 31442d 3b4c32 4a5e3d 697840 7a8a44 9fa44b 9fa44b b1b153 c4be5c c4be5c e3d777 fbf3aa f6e4d4') as [Ramp, Ramp, Ramp],
  [Mat.Mist]: Array(3).fill('263b40 34504c 4c6b57 566952 6d7f5e 8a9a6c c4c98a') as [Ramp, Ramp, Ramp],
  [Mat.Bark]: [
    '0a1415 101d1c 142726 1c2a26 24322a 2f3a2e 3b4434 4a503a',
    '101d1c 142726 1c2a26 24322a 2f3f2e 3f4f34 56603a 6a7040',
    '1c2420 2a2e22 3a3a26 4f4a2c 6a5f36 8a7a42 b39c56 d8c27a',
  ],
  // the walker: hair, hair light, skin, skin shade, red, mid red, dark red, blue light, blue, dark blue, white
  [Mat.Kid]: [
    '0a0f10 151d1c 94836f 6b5c4c 8a4230 6e3226 50261f 29435a 22364a 142230 c3c8a8',
    '0a0f10 1a1f18 ad9478 7a684f a14d33 803827 5e291f 2b4860 243a4d 162633 dcdfae',
    '0f1410 232414 d8b594 a17e5f c25f3d 9b4636 722f22 2f5068 263e53 17252f fdfcc5',
  ],
  // odds and ends: 0 black 1 cream 2 rust 3 orange 4 brown 5 light brown 6 blue 7 pale blue 8 grey 9 white 10 red 11 yellow 12 dark green
  [Mat.Props]: [
    '0a1415 b9b595 5c3020 8a4a2a 2a2a22 4a4432 2c4c62 6d8f94 4c5a56 d0d2bc 8a3a2c b8a44c 1b322b',
    '0a1415 cfc79c 6e3822 a5582e 33301f 5b5236 315670 7ba0a0 5a6a5e e2e0c0 a4442e cdb650 25472f',
    '0f1410 f0dfa8 86421f c8702f 463a20 80703e 38627c 9cc0b0 7a8468 fdfcdc c4502f ecd26a 3b4c32',
  ],
  [Mat.Floor]: [
    '0a1415 0c181b 101d1c 142726 142726 1b322b 1b322b 1b322b 244133 244133 2f4b37 2f4b37 45633d 618044',
    '101d1c 142726 1b322b 1b322b 25472f 25472f 25472f 2f4b37 3b4c32 45633d 45633d 618044 618044 98a951',
    '1b322b 25472f 31442d 3b4c32 3b4c32 4a5e3d 5f6f3c 697840 7a8a44 939846 9fa44b b1b153 c4be5c e3d777',
  ],
  // sky and distance; never shaded. 0-4 ridges far to near, 5-13 sky from the zenith down, 14 sun, 15 sun's halo
  [Mat.Glow]: Array(3).fill('8f9a62 6b7f55 47644a 2b4a3c 1b322b 4d7f78 5f9183 7aa38c 98b494 b7c396 d3cd90 e3d184 eed07a f4d98c fffbd6 fbeeb0') as [Ramp, Ramp, Ramp],
};

/** 16 tones across, three rows (shade, green, gold) per material. */
export function paletteTexture(): THREE.DataTexture {
  const d = new Uint8Array(16 * COUNT * 3 * 4);
  for (let m = 0; m < COUNT; m++) {
    RAMPS[m].forEach((ramp, s) => {
      const c = ramp.split(' ');
      for (let t = 0; t < 16; t++) {
        const v = parseInt(c[Math.min(t, c.length - 1)], 16);
        d.set([v >> 16, (v >> 8) & 255, v & 255, 255], ((m * 3 + s) * 16 + t) * 4);
      }
    });
  }
  const t = new THREE.DataTexture(d, 16, COUNT * 3);
  t.needsUpdate = true;
  return t;
}
