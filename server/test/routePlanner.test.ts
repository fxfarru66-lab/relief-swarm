import { expect, it } from 'vitest';
import { createRoutePlanner } from '../src/agents/routePlanner.js';
import { pathLengthKm } from '../src/lib/geo.js';
import { east, flood, graph, middle, northeast, northwest, ts, west } from './fixtures.js';

it('chooses the shortest road path and detours around a flooded direct road', () => {
  const dry = createRoutePlanner(graph, [], ts)(west, east, 'dry').route!;
  expect(dry.path).toEqual([west, middle, east]);
  const distant = { ...flood({ lat: 14, lng: 81 }), id: 'elsewhere' };
  const { route, events } = createRoutePlanner(graph, [flood(), distant], ts)(west, east, 'detour');
  const path = [west, northwest, northeast, east];
  expect(route).toMatchObject({
    path,
    safe: true,
    distanceKm: pathLengthKm(path),
    avoidedHazardIds: ['canal'],
  });
  expect(route!.etaMin).toBeGreaterThan(dry.etaMin);
  expect(events[0].message).toContain('safe delivery route');
  expect(events[0].message).toContain('avoiding North Canal flood (severity 1)');
});
it('returns null when all exits are flooded or the road network is disconnected', () => {
  const cut = [flood(), { ...flood(northwest), id: 'north' }];
  expect(createRoutePlanner(graph, cut, ts)(west, east, 'cut')).toMatchObject({
    route: null,
    events: [{ kind: 'warning' }],
  });
  expect(
    createRoutePlanner({ ...graph, edges: [] }, [], ts)(west, east, 'isolated').route,
  ).toBeNull();
});
it('removes nearby roads when the severity buffer grows', () => {
  const nearby = flood({ lat: 13.003, lng: middle.lng });
  expect(createRoutePlanner(graph, [nearby], ts)(west, east, 'watch').route?.path).toContainEqual(
    middle,
  );
  expect(
    createRoutePlanner(graph, [{ ...nearby, severity: 4 }], ts)(west, east, 'storm').route?.path,
  ).toContainEqual(northwest);
});
it('validates last-mile connectors and keeps actual off-graph endpoints', () => {
  const stop = { ...east, lng: east.lng + 0.008 };
  const safe = createRoutePlanner(graph, [], ts);
  expect(safe(west, stop, 'shelter').route?.path).toEqual([west, middle, east, stop]);
  expect(safe(west, { lat: 0, lng: 0 }, 'outside').route).toBeNull();
  const floodedConnector = flood({ ...east, lng: east.lng + 0.004 });
  expect(
    createRoutePlanner(graph, [floodedConnector], ts)(west, stop, 'last-mile').route,
  ).toBeNull();
});
it('allows a zero-length stop only on dry ground', () => {
  expect(createRoutePlanner(graph, [], ts)(west, west, 'here').route).toMatchObject({
    path: [west],
    etaMin: 0,
    distanceKm: 0,
  });
  expect(createRoutePlanner(graph, [flood(west)], ts)(west, west, 'here').route).toBeNull();
});
