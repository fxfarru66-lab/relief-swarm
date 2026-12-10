import { expect, it } from 'vitest';
import {
  centroid,
  describeMarkers,
  markerColor,
  markerRadius,
  markersFromDisasters,
  markersFromState,
  toVector,
  type Disaster,
  type GlobeMarker,
} from './markers';

const quake: Disaster = {
  id: 'EQ-1',
  type: 'EQ',
  kind: 'Earthquake',
  name: 'Earthquake in Papua New Guinea',
  alert: 'Orange',
  lat: -9.9,
  lng: 154.2,
  from: '2026-12-06',
  to: '2026-12-06',
};

it('averages polygon vertices and rejects empty polygons', () => {
  expect(
    centroid([
      { lat: 0, lng: 0 },
      { lat: 2, lng: 4 },
    ]),
  ).toEqual({ lat: 1, lng: 2 });
  expect(() => centroid([])).toThrow();
});

it('turns live disasters and the scenario into labelled markers', () => {
  expect(markersFromDisasters([quake])).toEqual([
    {
      id: 'EQ-1',
      lat: -9.9,
      lng: 154.2,
      kind: 'disaster',
      label: 'Earthquake: Earthquake in Papua New Guinea',
      alert: 'Orange',
    },
  ]);
  const scenario = markersFromState({
    hazards: [{ id: 'h', name: 'Adyar', severity: 4, polygon: [{ lat: 13, lng: 80 }] }],
    suppliers: [{ id: 's', name: 'Guindy depot', location: { lat: 13.01, lng: 80.2 } }],
  });
  expect(scenario.map((m) => [m.kind, m.label])).toEqual([
    ['scenario', 'Adyar'],
    ['warehouse', 'Guindy depot'],
  ]);
});

it('draws worse alerts larger and in alert colours', () => {
  const [orange] = markersFromDisasters([quake]);
  const red: GlobeMarker = { ...orange, alert: 'Red' };
  expect(markerRadius(red)).toBeGreaterThan(markerRadius(orange));
  expect(markerColor(red)).toBe('#ff3b30');
  expect(markerColor(orange)).toBe('#ff9f0a');
});

it('describes the globe for screen readers', () => {
  const [orange] = markersFromDisasters([quake]);
  expect(describeMarkers([orange, { ...orange, id: 'x', alert: 'Green' }])).toBe(
    '2 live disasters worldwide (1 orange or red alert), plus 0 hazard zones in the Chennai scenario',
  );
});

it('places lat/lng on the sphere where the texture puts them', () => {
  const [x, y, z] = toVector(90, 0, 100);
  expect(y).toBeCloseTo(100);
  expect(Math.hypot(x, z)).toBeCloseTo(0);
  const p = toVector(13, 80, 100);
  expect(Math.hypot(...p)).toBeCloseTo(100);
});
