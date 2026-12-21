import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ASSETS, ROSTER, getCar, type CarId } from '../config';

const draco = new DRACOLoader().setDecoderPath('/draco/').setWorkerLimit(2);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(draco);
if (import.meta.hot) import.meta.hot.dispose(() => draco.dispose());

// Only cache the next compressed file. Decoded scenes have a single owner.
let next: { id: CarId; bytes: Promise<ArrayBuffer | null> } | undefined;

async function download(id: CarId, progress?: (fraction: number) => void) {
  const car = getCar(id);
  const file = new THREE.FileLoader().setResponseType('arraybuffer');
  const bytes = await file.loadAsync(car?.model ?? ASSETS.carModel, (event) => {
    progress?.(Math.min(0.99, event.loaded / (event.total || car?.modelBytes || ASSETS.carModelBytes)));
  });
  if (typeof bytes === 'string') throw new Error('Expected a binary car model');
  return bytes;
}

export function preloadNext(id: CarId) {
  const target = ROSTER[(ROSTER.findIndex(car => car.id === id) + 1) % ROSTER.length].id;
  if (next?.id !== target) next = { id: target, bytes: download(target).catch(() => null) };
}

export async function loadCar(id: CarId, progress: (fraction: number) => void) {
  const cached = next?.id === id ? next.bytes : undefined;
  next = undefined;
  const bytes = (await cached) ?? await download(id, progress);
  progress(0.99);
  return (await loader.parseAsync(bytes, '')).scene;
}

export function disposeCar(root: THREE.Object3D) {
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture | THREE.Skeleton>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    resources.add(obj.geometry);
    if (obj instanceof THREE.SkinnedMesh) resources.add(obj.skeleton);
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) resources.add(value);
      }
    }
  });
  for (const item of resources) {
    item.dispose();
    if (item instanceof THREE.Texture && typeof ImageBitmap !== 'undefined' && item.image instanceof ImageBitmap) item.image.close();
  }
}
