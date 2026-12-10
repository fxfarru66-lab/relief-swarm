import { clamp01 } from './inkMotion';

const LIFETIME = 0.75;
const SAMPLE_INTERVAL = 1 / 90;
const CAPACITY = 192;

interface Point {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

const point = (): Point => ({ x: 0, y: 0, radius: 0, alpha: 0 });
export type StrokeSegment = (a: Point, b: Point) => void;

function midpoint(out: Point, a: Point, b: Point) {
  out.x = (a.x + b.x) * 0.5;
  out.y = (a.y + b.y) * 0.5;
  out.radius = (a.radius + b.radius) * 0.5;
  out.alpha = (a.alpha + b.alpha) * 0.5;
}

/** Sparse, timed control points. Each chord sweeps a continuous cross-section of ink. */
export function createInkStroke() {
  const knots = Array.from({ length: CAPACITY }, () => ({
    ...point(),
    deposited: 0,
    time: 0,
    start: true,
  }));
  const from = point();
  const end = point();
  const vertices = [point(), point()];
  let first = 0;
  let count = 0;
  let newStroke = true;
  let bucket = 0;
  let width = 0;
  let travelled = 0;
  const at = (i: number) => knots[(first + i) % CAPACITY];
  const append = () => {
    if (count === CAPACITY) {
      first = (first + 1) % CAPACITY;
      count--;
    }
    return at(count++);
  };

  function sample(x: number, y: number, time: number, scale: number) {
    const last = count ? at(count - 1) : null;
    if (!last || newStroke) {
      const p = append();
      p.x = x;
      p.y = y;
      p.time = time;
      p.start = true;
      p.deposited = 0;
      travelled = 0;
      width = 13 * scale;
      bucket = time;
      newStroke = false;
      return;
    }
    const distance = Math.hypot(x - last.x, y - last.y);
    if (distance === 0) return;
    const elapsed = time - last.time;
    // A resting cursor can move again after its ink has already dried.
    if (elapsed > 0.12) {
      newStroke = true;
      sample(last.x, last.y, time - 1 / 60, scale);
      sample(x, y, time, scale);
      return;
    }
    const dt = Math.max(0.001, elapsed);
    const speed = distance / dt;
    const target = scale * (13 + 32 * (speed / (speed + 700)));
    width += (target - width) * (1 - Math.exp(-dt / 0.024));
    travelled += distance;
    const keep = last.start || time - bucket >= SAMPLE_INTERVAL;
    const p = keep ? append() : last;
    if (keep) bucket = time;
    p.x = x;
    p.y = y;
    p.time = time;
    p.start = false;
    p.deposited = width * Math.min(1, travelled / (40 * scale));
  }

  function visit(time: number, segment: StrokeSegment) {
    // Retain the expired neighbour of a live knot so the tip reaches zero width.
    while (count > 1 && time - at(1).time >= LIFETIME) {
      first = (first + 1) % CAPACITY;
      count--;
    }
    if (count < 2 || time - at(count - 1).time >= LIFETIME) return;
    for (let i = 0; i < count; i++) {
      const p = at(i);
      const wet = clamp01(1 - (time - p.time) / LIFETIME);
      p.radius = p.deposited * wet * (0.5 + 0.5 * wet);
      p.alpha = wet * wet * (3 - 2 * wet);
    }
    for (let i = 0; i < count; i++) {
      const p = at(i);
      if (i === 0 || p.start) midpoint(from, p, p);
      const next = i + 1 < count && !at(i + 1).start ? at(i + 1) : p;
      midpoint(end, p, next);
      // Quadratic midpoints round corners. Subdivide until chord error is below
      // half a CSS pixel; the GPU covers the entire chord even on a fast flick.
      const bend = Math.hypot(from.x - 2 * p.x + end.x, from.y - 2 * p.y + end.y);
      const steps = Math.max(1, Math.ceil(Math.sqrt(bend / 2)));
      let prev = from;
      for (let j = 1; j <= steps; j++) {
        const u = j / steps;
        const a = (1 - u) ** 2;
        const b = 2 * u * (1 - u);
        const c = u * u;
        const v = vertices[j % 2];
        v.x = a * from.x + b * p.x + c * end.x;
        v.y = a * from.y + b * p.y + c * end.y;
        v.radius = a * from.radius + b * p.radius + c * end.radius;
        v.alpha = a * from.alpha + b * p.alpha + c * end.alpha;
        segment(prev, v);
        prev = v;
      }
      midpoint(from, end, end);
    }
  }

  return { sample, visit, lift: () => (newStroke = true) };
}

export type InkStroke = ReturnType<typeof createInkStroke>;
