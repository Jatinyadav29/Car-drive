#!/usr/bin/env node
/**
 * Car GLB pipeline: public/models/cars/source/*.glb → public/models/cars/optimized/*.glb
 *
 *  1. Bake every node transform into world space and drop animations, cameras and lights.
 *  2. Normalise: Y up, front of the car facing +Z, scaled to the real car's length,
 *     centred on X/Z, tyre contact patches on y = 0.
 *  3. Split the wheels out by geometry (names differ in every model): find the four tyres,
 *     then move every connected part that sits inside a tyre's cylinder and is centred on
 *     its axle (rim, tyre, disc, lug nuts) into `wheel_FL|FR|RL|RR`. Calipers stay on the body.
 *     Each wheel node's origin is its axle centre, so spinning is a rotation about local X.
 *  4. Simplify to the triangle budget, join by material, WebP 2K textures, Draco.
 *
 * Usage: node scripts/optimize-cars.mjs [name ...]   (default: every file in source/)
 * Writes a JSON summary of each car to public/models/cars/optimized/manifest.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, dequantize, draco, join, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';

const SRC = 'public/models/cars/source';
const OUT = 'public/models/cars/optimized';
const TRI_TARGET = 85_000;
const THREE_DEG = Math.PI / 180;
const TRI_MAX = 100_000;
const TRI_MIN = 50_000;
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Per-car facts the geometry can't tell us. `length` is the real car's length in metres.
 * `frontSign` is the raw-model axis sign the nose points along (after the length axis is
 * rotated onto Z); checked by eye in the preview renders.
 */
const CARS = {
  '2021_bmw_m4_competition': { length: 4.794, frontSign: +1 },
  audi_rs7_keyvany_free: { length: 5.009, frontSign: +1 },
  free_1975_porsche_911_930_turbo: { length: 4.291, frontSign: +1 },
  free_porsche_911_carrera_4s: { length: 4.519, frontSign: +1 },
  lamborghini_revuelto: { length: 4.947, frontSign: +1 },
  'mercedes-amg_gt3_red_bull_racing': { length: 4.746, frontSign: -1 },
};

const WHEELS = [
  { name: 'wheel_FL', front: true, left: true },
  { name: 'wheel_FR', front: true, left: false },
  { name: 'wheel_RL', front: false, left: true },
  { name: 'wheel_RR', front: false, left: false },
];

// ---------------------------------------------------------------- matrix helpers (column-major)
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const det3 = (m) =>
  m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
/** Inverse-transpose of the upper 3x3, for normals. Returns a 9-array, column-major. */
const normalMatrix = (m) => {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const D = -(b * i - c * h), E = a * i - c * g, F = -(a * h - b * g);
  const G = b * f - c * e, H = -(a * f - c * d), I = a * e - b * d;
  const det = a * A + b * B + c * C;
  // inverse = adj^T / det; inverse-transpose = adj / det (cofactor matrix)
  return [A, B, C, D, E, F, G, H, I].map((v) => v / det);
};

function transformPrim(prim, m) {
  const pos = prim.getAttribute('POSITION');
  if (pos) {
    const a = pos.getArray();
    for (let i = 0; i < a.length; i += 3) {
      const [x, y, z] = [a[i], a[i + 1], a[i + 2]];
      a[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      a[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      a[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    pos.setArray(a);
  }
  const n = normalMatrix(m);
  for (const [sem, mat] of [['NORMAL', n], ['TANGENT', [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]]]) {
    const acc = prim.getAttribute(sem);
    if (!acc) continue;
    const a = acc.getArray();
    const stride = acc.getElementSize();
    for (let i = 0; i < a.length; i += stride) {
      const [x, y, z] = [a[i], a[i + 1], a[i + 2]];
      let nx = mat[0] * x + mat[3] * y + mat[6] * z;
      let ny = mat[1] * x + mat[4] * y + mat[7] * z;
      let nz = mat[2] * x + mat[5] * y + mat[8] * z;
      const l = Math.hypot(nx, ny, nz) || 1;
      a[i] = nx / l; a[i + 1] = ny / l; a[i + 2] = nz / l;
    }
    acc.setArray(a);
  }
  if (det3(m) < 0) {
    const idx = prim.getIndices();
    if (idx) {
      const a = idx.getArray();
      for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
      idx.setArray(a);
    }
  }
}

/** Fresh, unshared, indexed copy of a primitive (accessors cloned). */
function clonePrim(doc, prim) {
  const p = doc.createPrimitive().setMode(prim.getMode()).setMaterial(prim.getMaterial());
  for (const sem of prim.listSemantics()) p.setAttribute(sem, prim.getAttribute(sem).clone());
  let idx = prim.getIndices();
  if (idx) idx = idx.clone();
  else {
    const n = prim.getAttribute('POSITION').getCount();
    idx = doc.createAccessor().setType('SCALAR').setArray(n > 65535 ? Uint32Array.from({ length: n }, (_, i) => i) : Uint16Array.from({ length: n }, (_, i) => i));
  }
  if (idx.getArray() instanceof Uint8Array) idx.setArray(Uint16Array.from(idx.getArray()));
  p.setIndices(idx);
  return p;
}

/** New primitive holding only the given triangles of `prim`, optionally offset by -origin. */
function subPrim(doc, prim, tris, origin) {
  const idx = prim.getIndices().getArray();
  const remap = new Map();
  const order = [];
  const outIdx = new Uint32Array(tris.length * 3);
  let o = 0;
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const v = idx[t * 3 + k];
    let nv = remap.get(v);
    if (nv === undefined) { nv = order.length; remap.set(v, nv); order.push(v); }
    outIdx[o++] = nv;
  }
  const p = doc.createPrimitive().setMode(4).setMaterial(prim.getMaterial());
  for (const sem of prim.listSemantics()) {
    const src = prim.getAttribute(sem);
    const sz = src.getElementSize();
    const sa = src.getArray();
    const da = new sa.constructor(order.length * sz);
    order.forEach((v, i) => { for (let k = 0; k < sz; k++) da[i * sz + k] = sa[v * sz + k]; });
    if (sem === 'POSITION' && origin) for (let i = 0; i < da.length; i += 3) { da[i] -= origin[0]; da[i + 1] -= origin[1]; da[i + 2] -= origin[2]; }
    p.setAttribute(sem, doc.createAccessor().setType(src.getType()).setArray(da).setNormalized(src.getNormalized()));
  }
  p.setIndices(doc.createAccessor().setType('SCALAR').setArray(order.length > 65535 ? outIdx : Uint16Array.from(outIdx)));
  return p;
}

/** Connected components of a primitive's triangles, joined by shared vertex *positions*. */
function components(prim) {
  const pos = prim.getAttribute('POSITION').getArray();
  const idx = prim.getIndices().getArray();
  const nv = pos.length / 3;
  const key = new Map();
  const pid = new Int32Array(nv);
  for (let v = 0; v < nv; v++) {
    const k = `${Math.round(pos[v * 3] * 1e4)},${Math.round(pos[v * 3 + 1] * 1e4)},${Math.round(pos[v * 3 + 2] * 1e4)}`;
    let id = key.get(k);
    if (id === undefined) { id = key.size; key.set(k, id); }
    pid[v] = id;
  }
  const parent = Int32Array.from({ length: key.size }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const ntri = idx.length / 3;
  for (let t = 0; t < ntri; t++) {
    const a = find(pid[idx[t * 3]]), b = find(pid[idx[t * 3 + 1]]), c = find(pid[idx[t * 3 + 2]]);
    if (a !== b) parent[a] = b;
    if (c !== find(b)) parent[c] = find(b);
  }
  const comps = new Map();
  for (let t = 0; t < ntri; t++) {
    const r = find(pid[idx[t * 3]]);
    let c = comps.get(r);
    if (!c) { c = { tris: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; comps.set(r, c); }
    c.tris.push(t);
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k];
      for (let d = 0; d < 3; d++) { const x = pos[v * 3 + d]; if (x < c.min[d]) c.min[d] = x; if (x > c.max[d]) c.max[d] = x; }
    }
  }
  return [...comps.values()].map((c) => ({ ...c, size: c.max.map((x, d) => x - c.min[d]), center: c.max.map((x, d) => (x + c.min[d]) / 2) }));
}

const boundsOf = (prims) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) {
    const a = p.getAttribute('POSITION').getArray();
    for (let i = 0; i < a.length; i += 3) for (let d = 0; d < 3; d++) { if (a[i + d] < min[d]) min[d] = a[i + d]; if (a[i + d] > max[d]) max[d] = a[i + d]; }
  }
  return { min, max, size: max.map((x, d) => x - min[d]), center: max.map((x, d) => (x + min[d]) / 2) };
};

/** Simplify every triangle primitive in place, weighting normals so shading survives. */
function simplifyDoc(doc, ratio, error, flags) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idxAcc = prim.getIndices();
      const idx = Uint32Array.from(idxAcc.getArray());
      const pos = Float32Array.from(prim.getAttribute('POSITION').getArray());
      const nrm = prim.getAttribute('NORMAL');
      const target = Math.max(3, Math.floor((idx.length * ratio) / 3) * 3);
      const [res] = nrm
        ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, Float32Array.from(nrm.getArray()), 3, [0.5, 0.5, 0.5], null, target, error, flags)
        : MeshoptSimplifier.simplify(idx, pos, 3, target, error, flags);
      if (res.length === 0) { prim.dispose(); continue; }
      idxAcc.setArray(pos.length / 3 > 65535 ? res : Uint16Array.from(res));
      compactPrimitive(prim);
    }
  }
}

const triCount = (doc) => {
  let t = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) if (p.getMode() === 4) t += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  return Math.round(t);
};

// ---------------------------------------------------------------- pipeline
async function processCar(io, name) {
  const spec = CARS[name];
  if (!spec) throw new Error(`No entry in CARS for ${name}`);
  const doc = await io.read(path.join(SRC, `${name}.glb`));
  const root = doc.getRoot();
  const credit = root.getAsset().extras ?? {};
  const log = (...a) => console.log(`[${name}]`, ...a);
  const srcTris = triCount(doc);

  await doc.transform(dequantize());
  for (const a of root.listAnimations()) a.dispose();
  for (const c of root.listCameras()) c.dispose();

  // 1. Bake world transforms into fresh primitives.
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  let prims = [];
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const world = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      if (p.getMode() !== 4) continue; // triangles only
      const c = clonePrim(doc, p);
      transformPrim(c, world);
      prims.push(c);
    }
  });
  for (const n of root.listNodes()) n.dispose();
  for (const m of root.listMeshes()) m.dispose();

  // Drop ground/shadow planes: flat, low, and at least as big as half the scene footprint.
  {
    const sb = boundsOf(prims);
    const footprint = Math.max(sb.size[0], sb.size[2]);
    prims = prims.filter((p) => {
      const pb = boundsOf([p]);
      const flat = pb.size[1] < 0.01 * Math.max(pb.size[0], pb.size[2]);
      const low = pb.max[1] < sb.min[1] + 0.15 * sb.size[1];
      const big = Math.max(pb.size[0], pb.size[2]) > 0.5 * footprint;
      if (flat && low && big) { log('dropped ground plane', pb.size.map((v) => v.toFixed(2)).join(' x ')); p.dispose(); return false; }
      return true;
    });
  }

  // 2. Normalise orientation and scale. Length axis → Z, nose → +Z.
  let b = boundsOf(prims);
  log('raw size', b.size.map((v) => v.toFixed(2)).join(' x '));
  const lengthOnX = b.size[0] > b.size[2];
  const s = spec.length / (lengthOnX ? b.size[0] : b.size[2]);
  // Rotate about Y: X→Z when the car lies along X. Then flip if the nose points to −Z.
  let R = lengthOnX ? [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  if (spec.frontSign < 0) R = mul([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1], R);
  const S = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
  const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.center[0], -b.min[1], -b.center[2], 1];
  const M = mul(S, mul(R, T));
  for (const p of prims) transformPrim(p, M);
  b = boundsOf(prims);
  log('normalised size', b.size.map((v) => v.toFixed(3)).join(' x '), 'm');

  // 3. Find the tyres among connected components.
  const comps = prims.map((p) => components(p));
  const all = comps.flatMap((cs, pi) => cs.map((c) => ({ ...c, pi })));
  if (process.env.DEBUG) {
    const buckets = {};
    for (const c of all) { const m = Math.max(...c.size); const k = m < 0.01 ? '<1cm' : m < 0.02 ? '<2cm' : m < 0.04 ? '<4cm' : m < 0.1 ? '<10cm' : '>=10cm'; buckets[k] = buckets[k] ?? [0, 0]; buckets[k][0]++; buckets[k][1] += c.tris.length; }
    log('component sizes [count, tris]', JSON.stringify(buckets));
  }
  const candidates = all.filter((c) => {
    const [sx, sy, sz] = c.size;
    return sy > 0.5 && sy < 0.9 && Math.abs(sy - sz) / sy < 0.12 && sx > 0.1 && sx < 0.5 && Math.abs(c.center[0]) > 0.45;
  });
  if (process.env.DEBUG) for (const c of candidates) log("cand", c.center.map((v) => v.toFixed(2)).join(","), "size", c.size.map((v) => v.toFixed(2)).join(","), "tris", c.tris.length, "prim", c.pi);
  const lowest = Math.min(...candidates.map((c) => c.min[1]));
  const wheels = [];
  for (const w of WHEELS) {
    const quad = candidates.filter((c) => c.min[1] < lowest + 0.08 && (c.center[2] > 0) === w.front && (c.center[0] > 0) === w.left);
    if (!quad.length) continue;
    const tyre = quad.reduce((a, c) => (c.size[1] > a.size[1] + 1e-3 || (Math.abs(c.size[1] - a.size[1]) < 1e-3 && c.size[0] > a.size[0]) ? c : a));
    // Some source models have the front wheels steered. The axle is the tyre's direction of
    // least spread in the XZ plane (smallest eigenvector of its XZ covariance).
    const pos = prims[tyre.pi].getAttribute('POSITION').getArray();
    const idx = prims[tyre.pi].getIndices().getArray();
    let sxx = 0, sxz = 0, szz = 0, n = 0;
    for (const t of tyre.tris) for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k];
      const dx = pos[v * 3] - tyre.center[0], dz = pos[v * 3 + 2] - tyre.center[2];
      sxx += dx * dx; sxz += dx * dz; szz += dz * dz; n++;
    }
    const major = 0.5 * Math.atan2((2 * sxz) / n, (sxx - szz) / n); // direction of largest spread
    let steer = major + Math.PI / 2; // axle ⟂ major
    steer = Math.atan2(Math.sin(steer), Math.cos(steer));
    if (steer > Math.PI / 2) steer -= Math.PI;
    if (steer < -Math.PI / 2) steer += Math.PI;
    // Below 3° it is more likely toe/camber or an asymmetric tyre mesh than steering.
    if (Math.abs(steer) < 3 * THREE_DEG) steer = 0;
    wheels.push({ ...w, center: [...tyre.center], r: tyre.size[1] / 2, xmin: tyre.min[0], xmax: tyre.max[0], steer });
    if (steer) log(`${w.name} is steered ${(steer / THREE_DEG).toFixed(1)}° in the source; straightening it`);
  }
  if (wheels.length !== 4) {
    log(`WARNING: found ${wheels.length}/4 tyres; wheels left on the body`);
    wheels.length = 0;
  }

  // Put the tyre contact patches on y = 0.
  const groundY = wheels.length ? Math.min(...wheels.map((w) => w.center[1] - w.r)) : b.min[1];
  if (Math.abs(groundY) > 1e-5) {
    const G = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -groundY, 0, 1];
    for (const p of prims) transformPrim(p, G);
    for (const c of all) { c.min[1] -= groundY; c.max[1] -= groundY; c.center[1] -= groundY; }
    for (const w of wheels) w.center[1] -= groundY;
  }

  // Assign components to wheels.
  const owner = (c) => {
    for (let k = 0; k < wheels.length; k++) {
      const w = wheels[k];
      const r = w.r * 1.04;
      if (c.min[1] < w.center[1] - r || c.max[1] > w.center[1] + r) continue;
      const rz = r + Math.abs(Math.sin(w.steer)) * w.r; // a steered wheel reaches further in Z
      if (c.min[2] < w.center[2] - rz || c.max[2] > w.center[2] + rz) continue;
      const inner = w.left ? [w.xmin - 0.7 * w.r, w.xmax + 0.05] : [w.xmin - 0.05, w.xmax + 0.7 * w.r];
      if (c.min[0] < inner[0] || c.max[0] > inner[1]) continue;
      const onAxis = Math.abs(c.center[1] - w.center[1]) < 0.15 * w.r && Math.abs(c.center[2] - w.center[2]) < 0.15 * w.r;
      const tiny = Math.max(...c.size) < 0.08 * w.r; // lug nuts, valve stems
      if (onAxis || tiny) return k;
    }
    return -1;
  };
  if (process.env.DEBUG) { const cnt = {}; for (const c of all) { const k = owner(c); cnt[k] = (cnt[k] ?? 0) + c.tris.length; } log("owner tris", JSON.stringify(cnt), "wheels", JSON.stringify(wheels.map((w) => [w.name, w.center.map((v) => +v.toFixed(2)), +w.r.toFixed(3)]))); }
  const body = doc.createMesh("body");
  const wheelMeshes = wheels.map((w) => doc.createMesh(w.name));
  prims.forEach((p, pi) => {
    const groups = new Map();
    for (const c of comps[pi]) {
      const k = owner(c);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(...c.tris);
    }
    if (groups.size === 1 && groups.has(-1)) { body.addPrimitive(p); return; }
    for (const [k, tris] of groups) {
      if (k < 0) body.addPrimitive(subPrim(doc, p, tris));
      else {
        const wp = subPrim(doc, p, tris, wheels[k].center);
        const a = wheels[k].steer;
        // Rotate about Y by the steer angle, which maps the axle onto X.
        if (a) transformPrim(wp, [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]);
        wheelMeshes[k].addPrimitive(wp);
      }
    }
    p.dispose();
  });

  const carNode = doc.createNode('car');
  scene.addChild(carNode);
  carNode.addChild(doc.createNode('body').setMesh(body));
  wheels.forEach((w, k) => carNode.addChild(doc.createNode(w.name).setMesh(wheelMeshes[k]).setTranslation(w.center)));

  // 4. Optimise.
  // Join by material first: the simplifier can't do much with hundreds of tiny primitives.
  await doc.transform(dedup(), prune(), join({ keepMeshes: true, keepNamed: true }), weld());
  const welded = triCount(doc);
  const snapshot = await io.writeBinary(doc);
  // Fixed ratio; raise the error bound (relative to each mesh's size) until under budget.
  const ratio = Math.min(1, TRI_TARGET / welded);
  // Normal-aware simplification (simplifyWithAttributes), so collapses that would bend the
  // shading cost error. `Prune` drops small disconnected bits (bolts, clips) under the error
  // bound; `Permissive` lets edges collapse across UV/normal seams, only if still over budget.
  const steps = [
    ...[0.0005, 0.001, 0.002, 0.004, 0.008].map((error) => ({ error, flags: ['Prune'] })),
    ...[0.002, 0.004, 0.008, 0.016, 0.03].map((error) => ({ error, flags: ['Prune', 'Permissive'] })),
  ];
  let out = doc;
  for (const { error, flags } of steps) {
    out = await io.readBinary(snapshot);
    if (ratio < 1) simplifyDoc(out, ratio, error, flags);
    const t = triCount(out);
    log(`simplify ratio=${ratio.toFixed(3)} error=${error} ${flags.join('+')} → ${t} tris`);
    if (t <= TRI_MAX) break;
  }
  await out.transform(dedup(), prune());

  let bytes;
  for (const size of [2048, 1024]) {
    const final = await io.readBinary(await io.writeBinary(out));
    await final.transform(
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 85 }),
      draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
    );
    const bin = await io.writeBinary(final);
    bytes = bin.byteLength;
    fs.writeFileSync(path.join(OUT, `${name}.glb`), bin);
    log(`textures ${size}px → ${(bytes / 1024 / 1024).toFixed(2)} MB`);
    if (bytes <= MAX_BYTES) { out = final; out.textureSize = size; break; }
  }

  const fb = boundsOf(out.getRoot().listMeshes().filter((m) => m.getName() === 'body').flatMap((m) => m.listPrimitives()));
  const tris = triCount(out);
  if (tris < TRI_MIN) log(`note: ${tris} tris, below ${TRI_MIN} (source had ${srcTris})`);
  return {
    name,
    credit,
    file: `/models/cars/optimized/${name}.glb`,
    bytes,
    sourceTris: srcTris,
    tris,
    textureSize: out.textureSize ?? 1024,
    size: fb.size.map((v) => +v.toFixed(3)),
    wheels: wheels.map((w) => ({ name: w.name, position: w.center.map((v) => +v.toFixed(3)), radius: +w.r.toFixed(3), sourceSteerDeg: +(w.steer / THREE_DEG).toFixed(1) })),
  };
}

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.encoder': await draco3d.createEncoderModule(),
  'draco3d.decoder': await draco3d.createDecoderModule(),
});
fs.mkdirSync(OUT, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(SRC).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
const manifestPath = path.join(OUT, 'manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
for (const name of names) {
  const t0 = Date.now();
  manifest[name] = await processCar(io, name);
  console.log(`[${name}] done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
