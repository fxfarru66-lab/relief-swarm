import { expect, it } from 'vitest';
import { fleetTracker } from '../src/agents/fleetTracker.js';
import { east, flood, middle, route, ts, vehicle, west } from './fixtures.js';

const truck = { ...vehicle, routeId: route.id, status: 'delivering' as const };
it('advances past a repeated junction on a Google route', () => {
  const loop = { ...route, source: 'google-routes' as const, path: [west, middle, west, east] };
  const first = fleetTracker(truck, loop, [], ts);
  const second = fleetTracker(first.vehicle, loop, [], ts);
  expect(second.vehicle.position).toEqual(west);
  expect(fleetTracker(second.vehicle, loop, [], ts)).toMatchObject({
    vehicle: { position: east },
    arrived: true,
  });
});
it('advances one segment per tick and reports arrival only at the destination', () => {
  const first = fleetTracker(truck, route, [], ts);
  expect(first).toMatchObject({ vehicle: { position: middle }, arrived: false });
  expect(first.events[0].message).toContain('tracking vehicle locations');
  expect(fleetTracker(first.vehicle, route, [], ts)).toMatchObject({
    vehicle: { position: east },
    arrived: true,
  });
  expect(truck.position).toEqual(west);
});
it('stops before a crossing even when both endpoints are dry', () => {
  const hazard = flood({ lat: west.lat, lng: (west.lng + middle.lng) / 2 });
  const result = fleetTracker(truck, route, [hazard], ts);
  expect(result).toMatchObject({
    arrived: false,
    vehicle: { status: 'blocked', position: west },
    events: [{ kind: 'warning', data: { hazardIds: ['canal'] } }],
  });
});
it('holds a truck whose position or route assignment no longer matches', () => {
  expect(fleetTracker({ ...truck, routeId: 'old' }, route, [], ts).vehicle.status).toBe('blocked');
  expect(
    fleetTracker({ ...truck, position: { lat: 13.1, lng: 80.2 } }, route, [], ts).arrived,
  ).toBe(false);
});
