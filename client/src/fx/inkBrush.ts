import type { Blob } from './ink';

export interface Trail extends Blob {
  born: number;
  hold: number;
}

export const now = () => performance.now() / 1000;

export const pushTrail = (
  trail: Trail[],
  x: number,
  y: number,
  r: number,
  hold: number,
  born = now(),
) => {
  trail.push({ x, y, r, born, hold });
  if (trail.length > 64) trail.shift();
};

/** Track the pointer and lay a continuous ink stroke from its last painted position. */
export function createInkBrush() {
  let px = -1e4;
  let py = -1e4;
  let lastPx = -1e4;
  let lastPy = -1e4;
  const onMove = (e: PointerEvent) => {
    px = e.clientX;
    py = e.clientY;
  };
  /**
   * Lay drops along the pointer's path, spaced under one radius apart so the
   * metaball shader melts them into one continuous stroke. A jump longer than
   * MAX_GAP (the pointer re-entering) starts a fresh stroke instead.
   */
  const MAX_GAP = 320;
  const stroke = (trail: Trail[], lx: number, ly: number, r: number, hold: number) => {
    const dx = px - lastPx;
    const dy = py - lastPy;
    const d = Math.hypot(dx, dy);
    const fresh = lastPx < -1e3 || d > MAX_GAP;
    const steps = fresh ? 1 : Math.min(16, Math.ceil(d / (r * 0.55)));
    for (let s = 1; s <= steps; s++) {
      const back = fresh ? 0 : 1 - s / steps;
      pushTrail(trail, lx - dx * back, ly - dy * back, r, hold);
    }
    lastPx = px;
    lastPy = py;
  };
  return {
    onMove,
    stroke,
    get x() {
      return px;
    },
    get y() {
      return py;
    },
    get distance() {
      return Math.hypot(px - lastPx, py - lastPy);
    },
  };
}

export type InkBrush = ReturnType<typeof createInkBrush>;
