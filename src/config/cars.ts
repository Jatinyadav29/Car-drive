/**
 * Selectable cars (task 3.1). Models come from `scripts/optimize-cars.mjs`, which writes
 * every GLB in the same frame so the game needs no per-car fix-ups:
 *
 * - metres, scaled to the real car's length; Y up; the nose faces **+Z** (the car's left is +X)
 * - centred on X/Z, with the tyre contact patches on y = 0
 * - Draco geometry and WebP textures: load with GLTFLoader + DRACOLoader (`/draco/`)
 * - nodes: `car` → `body` and `wheel_FL|FR|RL|RR`. Each wheel node sits at its axle centre
 *   (`position` below), so the wheel spins about its local X axis and steers about Y.
 *
 * `size` is the body's bounding box (mirrors included). Licences: docs/CREDITS.md.
 * Regenerate the numbers from public/models/cars/optimized/manifest.json after re-running the script.
 */

export type WheelNode = 'wheel_FL' | 'wheel_FR' | 'wheel_RL' | 'wheel_RR';

export interface CarWheel {
  node: WheelNode;
  front: boolean;
  left: boolean;
  /** Axle centre in model space (m). */
  position: readonly [number, number, number];
  radius: number;
}

export interface CarCredit {
  title: string;
  author: string;
  authorUrl: string;
  source: string;
  license: string;
  licenseUrl: string;
}

export interface CarDef {
  id: string;
  name: string;
  /** URL of the optimised GLB. */
  model: string;
  /** For the load progress bar when the server sends no Content-Length. */
  modelBytes: number;
  triangles: number;
  size: { width: number; height: number; length: number };
  /** Rear light overlay centre in metres, measured from centreline and ground. */
  rearLamp: readonly [number, number];
  wheels: readonly CarWheel[];
  credit: CarCredit;
}

export const CARS = [
  {
    id: 'bmw-m4',
    name: 'BMW M4 Competition',
    model: '/models/cars/optimized/2021_bmw_m4_competition.glb',
    modelBytes: 2_578_476,
    triangles: 94_204,
    size: { width: 2.093, height: 1.338, length: 4.794 },
    rearLamp: [0.59, 1.01],
    wheels: [
      { node: 'wheel_FL', front: true, left: true, position: [0.809, 0.344, 1.529], radius: 0.344 },
      { node: 'wheel_FR', front: true, left: false, position: [-0.81, 0.344, 1.556], radius: 0.344 },
      { node: 'wheel_RL', front: false, left: true, position: [0.81, 0.344, -1.314], radius: 0.344 },
      { node: 'wheel_RR', front: false, left: false, position: [-0.789, 0.344, -1.312], radius: 0.344 },
    ],
    credit: {
      title: '2021 BMW M4 Competition',
      author: 'Ricy',
      authorUrl: 'https://sketchfab.com/ngon_3d',
      source: 'https://sketchfab.com/3d-models/2021-bmw-m4-competition-d3f07b471d9f4a2c9a2acf79d88a3645',
      license: 'CC-BY-NC-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    },
  },
  {
    id: 'audi-rs7-keyvany',
    name: 'Audi RS7 Keyvany',
    model: '/models/cars/optimized/audi_rs7_keyvany_free.glb',
    modelBytes: 426_124,
    triangles: 89_137,
    size: { width: 2.095, height: 1.328, length: 5.009 },
    rearLamp: [0.59, 0.96],
    wheels: [
      { node: 'wheel_FL', front: true, left: true, position: [0.725, 0.382, 1.547], radius: 0.361 },
      { node: 'wheel_FR', front: true, left: false, position: [-0.799, 0.377, 1.497], radius: 0.36 },
      { node: 'wheel_RL', front: false, left: true, position: [0.837, 0.382, -1.307], radius: 0.381 },
      { node: 'wheel_RR', front: false, left: false, position: [-0.796, 0.378, -1.358], radius: 0.378 },
    ],
    credit: {
      title: 'Audi Rs7 Keyvany (Free)',
      author: 'Ermakov',
      authorUrl: 'https://sketchfab.com/Ermakovv',
      source: 'https://sketchfab.com/3d-models/audi-rs7-keyvany-free-69ae23d5cc5048518fb058ff9a4ea543',
      license: 'CC-BY-NC-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    },
  },
  {
    id: 'porsche-930-turbo',
    name: 'Porsche 911 Turbo (930)',
    model: '/models/cars/optimized/free_1975_porsche_911_930_turbo.glb',
    modelBytes: 4_904_560,
    triangles: 97_996,
    size: { width: 1.894, height: 1.552, length: 4.29 },
    rearLamp: [0.6, 0.64],
    wheels: [
      { node: 'wheel_FL', front: true, left: true, position: [0.757, 0.314, 1.238], radius: 0.314 },
      { node: 'wheel_FR', front: true, left: false, position: [-0.757, 0.314, 1.218], radius: 0.314 },
      { node: 'wheel_RL', front: false, left: true, position: [0.776, 0.314, -1.044], radius: 0.314 },
      { node: 'wheel_RR', front: false, left: false, position: [-0.776, 0.314, -1.044], radius: 0.314 },
    ],
    credit: {
      title: 'FREE 1975 Porsche 911 (930) Turbo',
      author: 'Lionsharp Studios',
      authorUrl: 'https://sketchfab.com/lionsharp',
      source: 'https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e',
      license: 'CC-BY-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
  },
  {
    id: 'porsche-911-carrera-4s',
    name: 'Porsche 911 Carrera 4S',
    model: '/models/cars/optimized/free_porsche_911_carrera_4s.glb',
    modelBytes: 720_016,
    triangles: 97_515,
    size: { width: 2.043, height: 1.201, length: 4.519 },
    rearLamp: [0.58, 0.87],
    wheels: [
      { node: 'wheel_FL', front: true, left: true, position: [0.764, 0.339, 1.273], radius: 0.339 },
      { node: 'wheel_FR', front: true, left: false, position: [-0.772, 0.339, 1.197], radius: 0.339 },
      { node: 'wheel_RL', front: false, left: true, position: [0.774, 0.339, -1.282], radius: 0.339 },
      { node: 'wheel_RR', front: false, left: false, position: [-0.774, 0.339, -1.282], radius: 0.339 },
    ],
    credit: {
      title: '(FREE) Porsche 911 Carrera 4S',
      author: 'Karol Miklas',
      authorUrl: 'https://sketchfab.com/karolmiklas',
      source: 'https://sketchfab.com/3d-models/free-porsche-911-carrera-4s-d01b254483794de3819786d93e0e1ebf',
      license: 'CC-BY-SA-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  },
  {
    id: 'lamborghini-revuelto',
    name: 'Lamborghini Revuelto',
    model: '/models/cars/optimized/lamborghini_revuelto.glb',
    modelBytes: 2_194_104,
    triangles: 88_875,
    size: { width: 2.264, height: 1.103, length: 4.945 },
    rearLamp: [0.65, 0.94],
    wheels: [
      { node: 'wheel_FL', front: true, left: true, position: [0.856, 0.333, 1.287], radius: 0.318 },
      { node: 'wheel_FR', front: true, left: false, position: [-0.863, 0.333, 1.287], radius: 0.318 },
      { node: 'wheel_RL', front: false, left: true, position: [0.84, 0.346, -1.494], radius: 0.346 },
      { node: 'wheel_RR', front: false, left: false, position: [-0.847, 0.346, -1.494], radius: 0.346 },
    ],
    credit: {
      title: 'Lamborghini Revuelto',
      author: 'Outlaw Games™',
      authorUrl: 'https://sketchfab.com/Outlaw_Games',
      source: 'https://sketchfab.com/3d-models/lamborghini-revuelto-4258ff5b559c45f2a470344f0e04c8cd',
      license: 'CC-BY-NC-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    },
  },
  {
    id: 'mercedes-amg-gt3',
    name: 'Mercedes-AMG GT3 (Red Bull Racing livery)',
    model: '/models/cars/optimized/mercedes-amg_gt3_red_bull_racing.glb',
    modelBytes: 4_925_820,
    triangles: 92_806,
    size: { width: 2.093, height: 1.197, length: 4.745 },
    rearLamp: [0.63, 0.9],
    wheels: [
      { node: 'wheel_FL', front: true, left: true, position: [0.878, 0.347, 1.38], radius: 0.347 },
      { node: 'wheel_FR', front: true, left: false, position: [-0.878, 0.347, 1.38], radius: 0.347 },
      { node: 'wheel_RL', front: false, left: true, position: [0.884, 0.364, -1.307], radius: 0.363 },
      { node: 'wheel_RR', front: false, left: false, position: [-0.884, 0.364, -1.307], radius: 0.363 },
    ],
    credit: {
      title: 'Mercedes-AMG GT3 Red Bull Racing',
      author: 'VTX',
      authorUrl: 'https://sketchfab.com/VTX_car',
      source: 'https://sketchfab.com/3d-models/mercedes-amg-gt3-red-bull-racing-035f061cb6624effbc483d5f9b5ecaba',
      license: 'CC-BY-NC-SA-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    },
  },
] as const satisfies readonly CarDef[];

export const getCar = (id: string): CarDef | undefined => CARS.find((c) => c.id === id);

/** Starter uses the original meshopt loader until model switching lands. */
export const STARTER = {
  id: 'blue-train',
  name: 'Bentley Blue Train',
  credit: {
    title: 'Vehicle "Blue Train" Bentley',
    author: 'Anton Sereda',
    authorUrl: 'https://sketchfab.com/antonsereda',
    source: 'https://sketchfab.com/3d-models/vehicle-blue-train-bentley-dccbd60ca5954cc09040f0554d9212cc',
    license: 'Sketchfab Standard',
    licenseUrl: 'https://sketchfab.com/licenses',
  },
} as const;

export const ROSTER = [STARTER, ...CARS] as const;
export type CarId = (typeof ROSTER)[number]['id'];
