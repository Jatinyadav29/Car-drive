# Credits and licences

Every third-party asset in the game, with its author, source and licence. The author, source and licence of each car were read from the `asset.extras` that Sketchfab embeds in each GLB, and are copied to `src/config/cars.ts` (`credit`).

## Car models

Personal portfolio roster: Bentley Blue Train (starter) plus all six models below. All seven are unlocked and selectable on the start screen.

All six are free downloads from Sketchfab. The optimised copies in `public/models/cars/optimized/` are **modified versions**: see [Changes made](#changes-made-to-the-six-additional-cars).

| Car (`id`) | Model | Author | Licence |
|---|---|---|---|
| `bmw-m4` | [2021 BMW M4 Competition](https://sketchfab.com/3d-models/2021-bmw-m4-competition-d3f07b471d9f4a2c9a2acf79d88a3645) | [Ricy](https://sketchfab.com/ngon_3d) | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| `audi-rs7-keyvany` | [Audi Rs7 Keyvany (Free)](https://sketchfab.com/3d-models/audi-rs7-keyvany-free-69ae23d5cc5048518fb058ff9a4ea543) | [Ermakov](https://sketchfab.com/Ermakovv) | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| `porsche-930-turbo` | [FREE 1975 Porsche 911 (930) Turbo](https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e) | [Lionsharp Studios](https://sketchfab.com/lionsharp) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `porsche-911-carrera-4s` | [(FREE) Porsche 911 Carrera 4S](https://sketchfab.com/3d-models/free-porsche-911-carrera-4s-d01b254483794de3819786d93e0e1ebf) | [Karol Miklas](https://sketchfab.com/karolmiklas) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `lamborghini-revuelto` | [Lamborghini Revuelto](https://sketchfab.com/3d-models/lamborghini-revuelto-4258ff5b559c45f2a470344f0e04c8cd) | [Outlaw Games™](https://sketchfab.com/Outlaw_Games) | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| `mercedes-amg-gt3` | [Mercedes-AMG GT3 Red Bull Racing](https://sketchfab.com/3d-models/mercedes-amg-gt3-red-bull-racing-035f061cb6624effbc483d5f9b5ecaba) | [VTX](https://sketchfab.com/VTX_car) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| blue-train (starter) | [Vehicle "Blue Train" Bentley](https://sketchfab.com/3d-models/vehicle-blue-train-bentley-dccbd60ca5954cc09040f0554d9212cc) | [Anton Sereda](https://sketchfab.com/antonsereda) | [Sketchfab Standard](https://sketchfab.com/licenses) per compressed GLB metadata. Permissions unverified (H1). |

Attribution line for the in-game credits screen (CC BY requires it wherever the model is shown):

> "2021 BMW M4 Competition" by Ricy, CC BY-NC 4.0 · "Audi Rs7 Keyvany (Free)" by Ermakov, CC BY-NC 4.0 · "FREE 1975 Porsche 911 (930) Turbo" by Lionsharp Studios, CC BY 4.0 · "(FREE) Porsche 911 Carrera 4S" by Karol Miklas, CC BY-SA 4.0 · "Lamborghini Revuelto" by Outlaw Games™, CC BY-NC 4.0 · "Mercedes-AMG GT3 Red Bull Racing" by VTX, CC BY-NC-SA 4.0. All models modified (simplified, re-oriented, rescaled, wheels separated, recompressed).

### Changes made to the six additional cars

Made by `scripts/optimize-cars.mjs` (`npm run cars:optimize`). The CC licences require modifications to be indicated:

- Animations, cameras and Sketchfab's ground/shadow planes removed. Node transforms baked into the geometry.
- Re-oriented (nose to +Z, Y up), rescaled to the real car's length and moved so that the tyres touch y = 0.
- Wheels split into four separate nodes (`wheel_FL|FR|RL|RR`). Front wheels that were modelled steered are rotated straight.
- Simplified to 50–100k triangles (meshoptimizer), with primitives merged by material.
- Geometry compressed with Draco. Textures re-encoded as WebP at no more than 2048 px.

### What the licences require of this project

- **Attribution (all six):** credit the author, title, source and licence, and say the model was modified. This file covers the repository. The game still needs a credits screen or an About link before release (TODO 3.x / 7.3).
- **NonCommercial (BMW, Audi, Revuelto, GT3):** the game must not be used commercially while these models are in it: no ads, paid builds, in-app purchases or sponsorship. Replace these four before any commercial release.
- **ShareAlike (Carrera 4S, GT3):** our modified GLBs of these two must be shared under the same licence (CC BY-SA 4.0, and CC BY-NC-SA 4.0 for the GT3). Don't put them under a more restrictive licence.
- **Trademarks are not covered:** CC licences cover the 3D models, not the brands. BMW, Audi, Porsche, Lamborghini, Mercedes-AMG and Keyvany names and badges, and the Red Bull and sponsor livery on the GT3, are trademarks of their owners. Fine for a personal, non-commercial project. Before any public promotion or commercial use, consider generic names and an unbranded GT3 livery (same concern as the "Bentley" name, ADR-009).

## Code and runtime files

| File | From | Licence |
|---|---|---|
| `public/draco/draco_decoder.wasm`, `draco_wasm_wrapper.js` | Google Draco, as shipped in `three/examples/jsm/libs/draco/gltf/` | Apache-2.0 |
| Fonts (Rajdhani, Outfit) | `@fontsource` packages | SIL Open Font License 1.1 |

Everything else (road, traffic, scenery, textures, audio) is generated in code.
