import * as THREE from 'three';
import { LANE_CENTERS, ROAD, ROAD_HALF_WIDTH, ROAD_TEXTURE } from '../config';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

/** Asphalt with lane dashes and edge lines; tiles along the road. */
export function createRoadTexture(maxAnisotropy: number) {
  const T = ROAD_TEXTURE;
  const ppm = T.pixelsPerMeter;
  const width = ROAD_HALF_WIDTH * 2;
  const [c, ctx] = canvas(Math.round(width * ppm), Math.round(T.tileLength * ppm));
  const toPx = (x: number) => (x + ROAD_HALF_WIDTH) * ppm;

  ctx.fillStyle = T.asphalt;
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < T.asphaltSpeckle; i++) {
    const v = 20 + Math.random() * 40;
    ctx.fillStyle = `rgba(${v},${v},${v + 4},${0.25 + Math.random() * 0.35})`;
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  // Tyre wear: darker bands in each lane.
  for (const x of LANE_CENTERS) {
    for (const side of [-0.9, 0.9]) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(toPx(x + side) - 0.5 * ppm, 0, ppm, c.height);
    }
  }
  const lw = T.lineWidth * ppm;
  ctx.fillStyle = T.lineColor;
  for (let lane = 1; lane < ROAD.laneCount; lane++) {
    const x = toPx(LANE_CENTERS[lane] - ROAD.laneWidth / 2);
    for (let z = 0; z < T.tileLength; z += T.dashLength * 2) {
      ctx.fillRect(x - lw / 2, z * ppm, lw, T.dashLength * ppm);
    }
  }
  ctx.fillStyle = T.edgeColor;
  for (const side of [-1, 1]) {
    const x = toPx(side * (ROAD_HALF_WIDTH - T.edgeLineInset));
    ctx.fillRect(x - lw / 2, 0, lw, c.height);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Dark verge: grass/gravel noise. */
export function createGroundTexture() {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = '#0a0d0c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const g = 14 + Math.random() * 26;
    ctx.fillStyle = `rgba(${g * 0.7},${g},${g * 0.8},0.5)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial falloff used for light pools, glows and blob shadows. */
export function createRadialTexture(inner: string, outer: string, size = 128) {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** City skyline silhouette with lit windows, wrapped around the horizon. */
export function createSkylineTexture() {
  const [c, ctx] = canvas(2048, 256);
  ctx.clearRect(0, 0, c.width, c.height);
  let x = 0;
  while (x < c.width) {
    const w = 20 + Math.random() * 60;
    const h = 30 + Math.random() * (Math.random() < 0.15 ? 200 : 110);
    ctx.fillStyle = '#05070c';
    ctx.fillRect(x, c.height - h, w, h);
    for (let wy = c.height - h + 6; wy < c.height - 4; wy += 7) {
      for (let wx = x + 4; wx < x + w - 4; wx += 6) {
        if (Math.random() < 0.18) {
          ctx.fillStyle = Math.random() < 0.7 ? 'rgba(255,196,120,0.9)' : 'rgba(170,200,255,0.8)';
          ctx.fillRect(wx, wy, 2, 3);
        }
      }
    }
    x += w + Math.random() * 14;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp moon disc with a faint halo. */
export function createMoonTexture(size = 128) {
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  const halo = ctx.createRadialGradient(r, r, r * 0.3, r, r, r);
  halo.addColorStop(0, 'rgba(200,215,255,0.35)');
  halo.addColorStop(1, 'rgba(200,215,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);
  const disc = ctx.createRadialGradient(r * 0.9, r * 0.9, 0, r, r, r * 0.3);
  disc.addColorStop(0, '#ffffff');
  disc.addColorStop(1, '#d9e2f5');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(r, r, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
