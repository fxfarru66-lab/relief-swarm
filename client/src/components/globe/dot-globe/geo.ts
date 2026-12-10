import { MASK_RLE } from './land-mask.generated';
import type { DotLayout } from './types';

/**
 * The globe's geography — the land mask, the point layouts and the
 * graticule. Pure maths (no `three`, no DOM except `buildMaskCanvas`).
 */

/** Globe radius, the camera's reference distance (dot sizes are px at it), vertical FOV. */
export const R = 100;
export const REF = 400;
export const FOV = 35;
export const D2R = Math.PI / 180;

export type Vec3 = [number, number, number];

/** Longitude / latitude (degrees) → a point on the sphere (y up, lon 0 facing +z). */
export const ll = (lon: number, lat: number, r = 1): Vec3 => [
  r * Math.cos(lat * D2R) * Math.sin(lon * D2R),
  r * Math.sin(lat * D2R),
  r * Math.cos(lat * D2R) * Math.cos(lon * D2R),
];

/* ── Land mask: 720×360 equirectangular bitmap (0.5°) ─────────────── */

export const MW = 720;
export const MH = 360;

export const MASK: Uint8Array = (() => {
  const m = new Uint8Array(MW * MH);
  let y = 0;
  for (const part of MASK_RLE.split(';')) {
    const [r, rep] = part.split('*');
    const runs = r.split(',').map((s) => parseInt(s, 36));
    const n = rep ? +rep : 1;
    for (let k = 0; k < n; k++) {
      let x = 0;
      let v = 0;
      for (const len of runs) {
        if (v) m.fill(1, y * MW + x, y * MW + x + len);
        x += len;
        v ^= 1;
      }
      y++;
    }
  }
  return m;
})();

export function isLand(lon: number, lat: number): boolean {
  let col = Math.floor(((lon + 180) / 360) * MW);
  col = ((col % MW) + MW) % MW;
  const row = Math.min(MH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * MH)));
  return MASK[row * MW + col] === 1;
}

/** The share of the sphere's area that is land — scales the sample count so `density` ≈ dots on land. */
export const LAND_FRAC: number = (() => {
  let land = 0;
  let all = 0;
  for (let r = 0; r < MH; r++) {
    const w = Math.cos((90 - ((r + 0.5) / MH) * 180) * D2R);
    let c = 0;
    for (let x = 0; x < MW; x++) c += MASK[r * MW + x];
    land += c * w;
    all += MW * w;
  }
  return land / all;
})();

/* ── Points ───────────────────────────────────────────────────────── */

export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GlobePoints {
  pos: Float32Array;
  /** Per-dot size factor (0.25–2.45, cubic — most small, a few large). */
  scale: Float32Array;
  /** Per-dot random — twinkle phase, glyph pick, two-colour pick. */
  rand: Float32Array;
  count: number;
}

/** Sample the sphere (fixed seeds — the same dots every time) and keep the land. */
export function generate(density: number, dist: DotLayout): GlobePoints {
  const total = Math.round(density / LAND_FRAC);
  const rng = mulberry32(1729);
  const attr = mulberry32(42);
  const pos: number[] = [];
  const scale: number[] = [];
  const rand: number[] = [];
  const keep = (lon: number, lat: number) => {
    if (!isLand(lon, lat)) return;
    pos.push(...ll(lon, lat, R));
    const r = attr();
    scale.push(0.25 + 2.2 * r * r * r);
    rand.push(attr());
  };
  if (dist === 'fib') {
    const GA = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < total; i++) {
      const y = 1 - (2 * (i + 0.5)) / total;
      keep(Math.atan2(Math.cos(GA * i), Math.sin(GA * i)) / D2R, Math.asin(y) / D2R);
    }
  } else if (dist === 'rows') {
    const a = Math.sqrt((4 * Math.PI) / total);
    const nLat = Math.round(Math.PI / a);
    for (let j = 0; j < nLat; j++) {
      const lat = -90 + ((j + 0.5) * 180) / nLat;
      const nLon = Math.max(1, Math.round((2 * Math.PI * Math.cos(lat * D2R)) / a));
      for (let k = 0; k < nLon; k++) keep(-180 + ((k + (j % 2) * 0.5) * 360) / nLon, lat);
    }
  } else {
    for (let i = 0; i < total; i++) keep(rng() * 360 - 180, Math.asin(2 * rng() - 1) / D2R);
  }
  return {
    pos: new Float32Array(pos),
    scale: new Float32Array(scale),
    rand: new Float32Array(rand),
    count: scale.length,
  };
}

/* ── Graticule ────────────────────────────────────────────────────── */

export function gridLines(step: number, mer: boolean, par: boolean): Vec3[][] {
  const lines: Vec3[][] = [];
  const r = R * 1.002;
  if (mer) {
    for (let lon = -180; lon < 180; lon += step) {
      const l: Vec3[] = [];
      for (let lat = -90; lat <= 90; lat += 2) l.push(ll(lon, lat, r));
      lines.push(l);
    }
  }
  if (par) {
    for (let lat = -90 + step; lat < 90; lat += step) {
      const l: Vec3[] = [];
      for (let lon = -180; lon <= 180; lon += 2) l.push(ll(lon, lat, r));
      lines.push(l);
    }
  }
  return lines;
}

/** Polylines → a flat LineSegments position buffer. */
export const flatSegs = (lines: Vec3[][]): Float32Array => {
  const a: number[] = [];
  for (const l of lines) for (let i = 0; i < l.length - 1; i++) a.push(...l[i], ...l[i + 1]);
  return new Float32Array(a);
};

/* ── Smooth land field for the surface styles ─────────────────────── */

/** The 0.5° mask, padded with wrapped columns, upscaled to 2048×1024 and blurred — what the sphere shader samples. */
export function buildMaskCanvas(): HTMLCanvasElement {
  const pad = 12;
  const sw = MW + pad * 2;
  const sh = MH + pad * 2;
  const sm = document.createElement('canvas');
  sm.width = sw;
  sm.height = sh;
  const sg = sm.getContext('2d');
  if (!sg) throw new Error('2D canvas unavailable');
  const id = sg.createImageData(sw, sh);
  for (let y = 0; y < sh; y++) {
    const sy = Math.min(MH - 1, Math.max(0, y - pad));
    for (let x = 0; x < sw; x++) {
      const v = MASK[sy * MW + ((((x - pad) % MW) + MW) % MW)] * 255;
      const i = (y * sw + x) * 4;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
      id.data[i + 3] = 255;
    }
  }
  sg.putImageData(id, 0, 0);
  const W = 2048;
  const H = 1024;
  const k = W / MW;
  const big = document.createElement('canvas');
  big.width = W;
  big.height = H;
  const g = big.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.filter = 'blur(2.5px)';
  g.drawImage(sm, -pad * k, -pad * k, sw * k, sh * k);
  return big;
}
