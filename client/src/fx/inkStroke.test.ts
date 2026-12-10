import { describe, expect, it } from 'vitest';
import { createInkStroke } from './inkStroke';

function trace(stroke: ReturnType<typeof createInkStroke>, time: number) {
  const edges: { x0: number; y0: number; x1: number; y1: number; r: number; alpha: number }[] = [];
  stroke.visit(time, (a, b) => {
    if (a.x !== b.x || a.y !== b.y) {
      edges.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, r: b.radius, alpha: b.alpha });
    }
  });
  return edges;
}

describe('hero ink', () => {
  it('sweeps every pixel of a fast flick and rounds the next corner', () => {
    const stroke = createInkStroke();
    stroke.sample(10, 20, 1, 1);
    stroke.sample(1100, 20, 1.016, 1);
    stroke.sample(1100, 500, 1.032, 1);
    const edges = trace(stroke, 1.032);
    expect(edges[0]).toMatchObject({ x0: 10, y0: 20 });
    expect(edges.at(-1)).toMatchObject({ x1: 1100, y1: 500 });
    expect(edges.some((e) => e.x1 < 1100 && e.y1 > 20)).toBe(true);
    for (let i = 1; i < edges.length; i++) {
      expect(edges[i].x0).toBe(edges[i - 1].x1);
      expect(edges[i].y0).toBe(edges[i - 1].y1);
    }
  });

  it('thickens with speed and dries to transparent over 0.75 seconds', () => {
    const make = (step: number) => {
      const stroke = createInkStroke();
      for (let i = 0; i <= 30; i++) stroke.sample(i * step, 10, i / 60, 1);
      return stroke;
    };
    const fast = make(30);
    const wet = trace(fast, 0.5);
    const head = wet.at(-1)!;
    expect(head.r).toBeGreaterThan(1.5 * trace(make(2), 0.5).at(-1)!.r);
    expect(wet[0].r).toBeLessThan(head.r * 0.1);
    const drying = trace(fast, 0.861).at(-1)!;
    expect(drying.r).toBeLessThan(head.r);
    expect(drying.alpha).toBeCloseTo(0.53, 1);
    expect(trace(fast, 1.244).at(-1)!.alpha).toBeLessThan(0.001);
    expect(trace(fast, 1.256)).toHaveLength(0);
  });

  it('keeps a full lifetime at high input rates and separates strokes on re-entry', () => {
    const stroke = createInkStroke();
    for (let i = 0; i <= 2000; i++) stroke.sample(i, 0, i / 1000, 1);
    const edges = trace(stroke, 2);
    expect(edges[0].x0).toBeLessThanOrEqual(1250);
    expect(edges.at(-1)?.x1).toBe(2000);
    stroke.lift();
    stroke.sample(0, 150, 2.01, 1);
    stroke.sample(10, 150, 2.02, 1);
    expect(trace(stroke, 2.02).every((e) => e.y0 === e.y1)).toBe(true);
  });
});
