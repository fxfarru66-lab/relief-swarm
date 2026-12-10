import { expect, it } from 'vitest';
import {
  centroid,
  describeMarkers,
  markerRadius,
  markersFromState,
  supportsWebGL,
} from './markers';

const square = [
  { lat: 2, lng: 6 },
  { lat: 4, lng: 6 },
  { lat: 4, lng: 8 },
  { lat: 2, lng: 8 },
];
const hazard = { id: 'flood', kind: 'hazard' as const, lat: 3, lng: 7, severity: 2 };
const warehouse = { id: 'depot', kind: 'warehouse' as const, lat: 5, lng: 9 };

it('finds the centre of a square', () => {
  expect(centroid(square)).toEqual({ lat: 3, lng: 7 });
});

it('rejects an empty polygon', () => {
  expect(() => centroid([])).toThrow();
});

it('pins hazards at their centroid with severity and warehouses at supplier locations', () => {
  const markers = markersFromState({
    hazards: [{ id: 'flood', polygon: square, severity: 2 }],
    suppliers: [{ id: 'depot', location: { lat: 5, lng: 9 } }],
  });
  expect(markers).toHaveLength(2);
  expect(markers).toEqual(expect.arrayContaining([hazard, warehouse]));
});

it('increases hazard radius with severity and keeps warehouse radius fixed', () => {
  expect(markerRadius({ ...hazard, severity: 5 })).toBeGreaterThan(markerRadius(hazard));
  expect(markerRadius({ ...warehouse, severity: 5 })).toBe(markerRadius(warehouse));
});

it('uses singular and plural marker names', () => {
  expect(describeMarkers([hazard, warehouse, warehouse])).toBe(
    '1 active flood zone and 2 relief warehouses marked',
  );
  expect(describeMarkers([hazard, hazard, warehouse])).toBe(
    '2 active flood zones and 1 relief warehouse marked',
  );
});

it('reports no WebGL support in jsdom', () => {
  expect(supportsWebGL()).toBe(false);
});
