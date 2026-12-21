/**
 * Dev-only garage preview (`/garage-preview.html`, not part of the production build).
 * Loads each car from config/cars.ts so the optimised GLBs can be checked by eye:
 * orientation (+Z nose), ground contact (y = 0), scale, and that the wheels spin and steer
 * as separate nodes. The real garage scene is task 3.3.
 *
 * URL params for screenshots: ?car=<id>&angle=<deg>&view=top|side|front&spin=0&steer=1&turntable=0&helpers=0&body=0
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CARS, type CarDef } from '../config/cars';

const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const select = $<HTMLSelectElement>('car');
const status = $<HTMLDivElement>('status');
const info = $<HTMLDListElement>('info');
const toggles = {
  turntable: $<HTMLInputElement>('turntable'),
  spin: $<HTMLInputElement>('spin'),
  steer: $<HTMLInputElement>('steer'),
  helpers: $<HTMLInputElement>('helpers'),
};
for (const [k, el] of Object.entries(toggles)) if (params.get(k) === '0') el.checked = false;
if (params.get('steer') === '1') toggles.steer.checked = true;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#14171f');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100);
camera.position.set(5.4, 2.2, 5.4);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.9, 0.55, -0.6);
controls.enableDamping = true;
if (params.get('view') === 'top') {
  camera.position.set(0, 11, 0.001);
  controls.target.set(0, 0, 0);
} else if (params.get('view') === 'front') {
  camera.position.set(0, 0.4, 11);
  controls.target.set(0, 0.5, 0);
} else if (params.get('view') === 'side') {
  camera.position.set(9, 0.7, 0);
  controls.target.set(0, 0.6, 0);
}

const key = new THREE.DirectionalLight('#ffffff', 2.2);
key.position.set(4, 8, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
scene.add(key, new THREE.HemisphereLight('#bcd2ff', '#20242c', 0.5));

const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: '#1c2029', roughness: 0.85 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002;
floor.receiveShadow = true;
scene.add(floor);

const guides = new THREE.Group();
const grid = new THREE.GridHelper(10, 20, '#5a6375', '#323846');
guides.add(
  grid,
  new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.01, 0), 3.4, '#4f8cff', 0.35, 0.2),
  new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0.01, 0), 1.6, '#ff5a5a', 0.25, 0.15),
);
scene.add(guides);

const turntable = new THREE.Group();
scene.add(turntable);

const draco = new DRACOLoader().setDecoderPath('/draco/');
const loader = new GLTFLoader().setDRACOLoader(draco);
const cache = new Map<string, Promise<THREE.Group>>();

interface Loaded {
  def: CarDef;
  root: THREE.Object3D;
  wheels: { obj: THREE.Object3D; front: boolean; rest: THREE.Quaternion }[];
}
let current: Loaded | null = null;
let token = 0;

for (const c of CARS) select.add(new Option(c.name, c.id));
select.value = CARS.some((c) => c.id === params.get('car')) ? params.get('car')! : CARS[0].id;

const mb = (b: number) => `${(b / 1048576).toFixed(2)} MB`;
const fmt = (n: number) => n.toLocaleString('en-US');

async function show(id: string) {
  const def = CARS.find((c) => c.id === id)!;
  const my = ++token;
  status.textContent = 'Loading…';
  const t0 = performance.now();
  if (!cache.has(def.model)) cache.set(def.model, loader.loadAsync(def.model).then((g) => g.scene));
  let root: THREE.Group;
  try {
    root = await cache.get(def.model)!;
  } catch (e) {
    status.textContent = `Failed to load ${def.model}: ${(e as Error).message}`;
    return;
  }
  if (my !== token) return;
  if (current) {
    turntable.remove(current.root);
    for (const w of current.wheels) w.obj.quaternion.copy(w.rest);
  }
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.castShadow = m.receiveShadow = true;
  });
  turntable.add(root);
  // ?body=0 hides the body so the wheel nodes can be checked on their own.
  const bodyNode = root.getObjectByName('body');
  if (bodyNode) bodyNode.visible = params.get('body') !== '0';

  // Axle markers, so the wheel origins can be checked against the tyres.
  root.getObjectByName('__axles')?.removeFromParent();
  const axles = new THREE.Group();
  axles.name = '__axles';
  for (const w of def.wheels) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w.radius, 0.008, 6, 48), new THREE.MeshBasicMaterial({ color: '#ffd84a' }));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(w.position[0] + Math.sign(w.position[0]) * 0.2, w.position[1], w.position[2]);
    axles.add(ring);
  }
  root.add(axles);

  const wheels = def.wheels.flatMap((w) => {
    const obj = root.getObjectByName(w.node);
    return obj ? [{ obj, front: w.front, rest: obj.quaternion.clone() }] : [];
  });
  current = { def, root, wheels };

  const box = new THREE.Box3().setFromObject(root.getObjectByName('car') ?? root);
  const size = box.getSize(new THREE.Vector3());
  let tris = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry.index) tris += m.geometry.index.count / 3;
  });
  const missing = def.wheels.length - wheels.length;
  info.innerHTML = `
    <dt>File</dt><dd>${mb(def.modelBytes)}</dd>
    <dt>Triangles</dt><dd>${fmt(Math.round(tris))}</dd>
    <dt>Size (W×H×L)</dt><dd>${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m</dd>
    <dt>Lowest point</dt><dd>y = ${box.min.y.toFixed(3)} m</dd>
    <dt>Wheels</dt><dd>${wheels.length}/4 nodes${missing ? ' ⚠' : ''}, r ${def.wheels.map((w) => w.radius.toFixed(2)).join(' / ')}</dd>
    <dt>Model</dt><dd><a href="${def.credit.source}" target="_blank" rel="noopener">${def.credit.title}</a></dd>
    <dt>Author</dt><dd><a href="${def.credit.authorUrl}" target="_blank" rel="noopener">${def.credit.author}</a></dd>
    <dt>Licence</dt><dd><a href="${def.credit.licenseUrl}" target="_blank" rel="noopener">${def.credit.license}</a></dd>`;
  status.textContent = `Loaded in ${Math.round(performance.now() - t0)} ms`;
  document.body.dataset.ready = def.id;
  history.replaceState(null, '', `?${new URLSearchParams({ ...Object.fromEntries(params), car: def.id })}`);
}

const step = (d: number) => {
  const i = CARS.findIndex((c) => c.id === select.value);
  select.value = CARS[(i + d + CARS.length) % CARS.length].id;
  void show(select.value);
};
select.addEventListener('change', () => void show(select.value));
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

turntable.rotation.y = THREE.MathUtils.degToRad(Number(params.get('angle') ?? 0));
const steerQ = new THREE.Quaternion();
const spinQ = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
let spin = 0;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (toggles.turntable.checked) turntable.rotation.y += dt * 0.35;
  if (toggles.spin.checked) spin += dt * 6;
  guides.visible = toggles.helpers.checked;
  current?.root.getObjectByName('__axles')?.traverse((o) => (o.visible = toggles.helpers.checked));
  const steer = toggles.steer.checked ? Math.sin(clock.elapsedTime * 1.2) * 0.45 : 0;
  for (const w of current?.wheels ?? []) {
    spinQ.setFromAxisAngle(X, spin);
    steerQ.setFromAxisAngle(Y, w.front ? steer : 0);
    w.obj.quaternion.copy(w.rest).premultiply(spinQ).premultiply(steerQ);
  }
  controls.update();
  renderer.render(scene, camera);
});

void show(select.value);
