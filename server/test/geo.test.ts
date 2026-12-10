import { describe, expect, it } from 'vitest';
import {
  haversineKm,
  pathIntersectsAnyHazard,
  pathLengthKm,
  pointInPolygon,
  samePosition,
  segmentIntersectsPolygon,
} from '../src/lib/geo.js';
import { east, flood, middle, northeast, northwest, west } from './fixtures.js';

describe('road and flood geometry', () => {
  const zone = flood(),
    ring = zone.polygon;
  it('measures Chennai to Bengaluru within 10 km of 290 km', () => {
    const km = haversineKm({ lat: 13.0827, lng: 80.2707 }, { lat: 12.9716, lng: 77.5946 });
    expect(Math.abs(km - 290)).toBeLessThanOrEqual(10);
  });
  it('includes polygon boundaries in both open and closed rings', () => {
    for (const polygon of [ring, [...ring, ring[0]]]) {
      expect(pointInPolygon(middle, polygon)).toBe(true);
      expect(pointInPolygon(ring[0], polygon)).toBe(true);
      expect(pointInPolygon({ lat: ring[0].lat, lng: middle.lng }, polygon)).toBe(true);
      expect(pointInPolygon(east, polygon)).toBe(false);
    }
    expect(pointInPolygon(west, [])).toBe(false);
  });
  it('detects crossings, contained segments and contact, leaving parallel roads open', () => {
    expect(segmentIntersectsPolygon(west, east, ring)).toBe(true);
    expect(segmentIntersectsPolygon(middle, middle, ring)).toBe(true);
    expect(segmentIntersectsPolygon(west, ring[0], ring)).toBe(true);
    expect(segmentIntersectsPolygon(northwest, northeast, ring)).toBe(false);
  });
  it('returns intersected IDs once across segments and applies optional severity clearance', () => {
    expect(
      pathIntersectsAnyHazard([west, middle, east], [zone, { ...flood(northwest), id: 'north' }]),
    ).toEqual(['canal']);
    const nearby = flood({ lat: 13.003, lng: middle.lng }, 4);
    expect(pathIntersectsAnyHazard([west, east], [nearby])).toEqual([]);
    expect(pathIntersectsAnyHazard([west, east], [nearby], 0.08)).toEqual(['canal']);
    expect(pathIntersectsAnyHazard([middle], [zone])).toEqual(['canal']);
  });
  it('sums only consecutive segments and compares coordinates by value', () => {
    expect(pathLengthKm([west, east, west])).toBeCloseTo(2 * haversineKm(west, east), 10);
    expect(pathLengthKm([])).toBe(0);
    expect(pathLengthKm([west])).toBe(0);
    expect(samePosition(west, { ...west })).toBe(true);
    expect(samePosition(west, east)).toBe(false);
  });
});
