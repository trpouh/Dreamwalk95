# Credits

Everything in Dreamwalk 95 is made in code. Nearly all of it is generated at
runtime; Winter Station, Mushroom Hollow, the Reading Room's clouds and reader, and the models of
Amber Hills, The Drowned Ring, A Thousand Steeples, The Spillway, What Is
Waiting, Empty Olympus, The Rain Gate, The Woodpecker and The Pearl Fishers are
generated ahead of time by this project's own Blender scripts (`tools/horns`,
`tools/hollow`, `tools/reading`, `tools/amber`, `tools/drowned`, `tools/steeples`,
`tools/spillway`, `tools/waiting`, `tools/olympus`, `tools/rain`,
`tools/woodpecker`, `tools/pearls`). Two things come from
elsewhere: the giant glass hand in the Cloud Keys scene, an imported 3D model, and the
photographed surfaces in The Drowned Ring, The Spillway, The Rain Gate and The Woodpecker
(which uses those of The Spillway).

## Surfaces: `public/textures/drowned-*.jpg`

- **Assets:** "Cracked Concrete Wall" (`plaster`), "Dirty Concrete" (`concrete`), "Bark Brown 02" (`bark`)
- **Source:** Poly Haven, <https://polyhaven.com/textures>
- **License:** CC0 (public domain), no attribution required
- **Changes:** saved again at lower JPEG quality; coloured and mixed by the game's shaders

## Surfaces and the morning: `public/textures/spillway-*.jpg`

- **Assets:** `concrete_layers_02` (`concrete`), `dirty_concrete` (`worn`), `rusty_metal_04` (`metal`), and the panorama
  `rolling_hills` (`morning`)
- **Source:** Poly Haven, <https://polyhaven.com>
- **License:** CC0 (public domain), no attribution required
- **Changes:** made smaller and saved as JPEG; contact shadows multiplied into the colour; relief and roughness packed into one
  picture; the panorama cropped around the sun

## Surfaces: `public/textures/rain-*.jpg`

- **Assets:** "Lichen Rock" (`rock`), "Forest Leaves 02" (`moss`) and "Aerial Grass Rock" (`field`)
- **Source:** Poly Haven, <https://polyhaven.com/textures>
- **License:** CC0 (public domain), no attribution required
- **Changes:** made smaller and saved as JPEG; relief and roughness packed into one picture

## The song in Empty Olympus

The melody is the Seikilos epitaph (first or second century, public domain), arranged for this game. The English lines are our own translation.

## The song and the picture in The Pearl Fishers

- **Song:** "Je crois entendre encore" from *Les pêcheurs de perles* (1863) by Georges Bizet (1838-1875), words by Eugène Cormon and
  Michel Carré. Public domain. Melody and bass follow the score; the arrangement and the English lines are our own.
- **Picture:** the world is modelled after a hand-coloured engraving of the La Scala production of 20 March 1886, signed Bonamore.
  The picture itself is not in the game, which is painted in oil rather than engraved.

## Hand model: `public/models/hand-right.glb`

- **Asset:** "generic-hand" (right hand), from the WebXR Input Profiles
  asset package
- **Source:** <https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand>
  (file `right.glb`)
- **Author / copyright:** Copyright (c) 2019 Amazon, WebXR Input Profiles
  contributors
- **License:** MIT, as stated in the package's own license file:
  <https://github.com/immersive-web/webxr-input-profiles/blob/main/packages/assets/LICENSE.md>.
  The package README also says its assets are available under the MIT
  license.
- **Changes:** none to the file. At runtime the game re-parents the joints
  into finger chains, poses them, and replaces the material with its own
  glass shader.

This is an interim model. It is rigged with the 25 WebXR hand joints but is
low-poly, so it has no fingernails or tendon detail. A more realistic
CC-BY candidate is ["Hand" by Zulkhan](https://sketchfab.com/3d-models/hand-2357fc26996545b99db0bff16d87efa6)
(CC Attribution 4.0, rigged). It needs a Sketchfab login to download. If
you swap it in, update this file and the in-game credits with the CC-BY
attribution.

### MIT License (generic-hand)

```
MIT License

Copyright (c) 2019 Amazon

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished
to do so, subject to the following conditions:

The above copyright notice and this permission notice (including the next
paragraph) shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS
OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF
OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```
