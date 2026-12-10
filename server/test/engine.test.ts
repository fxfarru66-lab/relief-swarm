import { expect, it } from 'vitest';
import { createRoutePlanner } from '../src/agents/routePlanner.js';
import { ruleCoordinator } from '../src/agents/ruleCoordinator.js';
import { pathIntersectsAnyHazard, roadClearanceKmPerLevel } from '../src/lib/geo.js';
import { createSimulation } from '../src/sim/engine.js';
import { updateJourneys } from '../src/sim/journeys.js';
import { dispatchState, east, flood, middle, northwest, request, vehicle } from './fixtures.js';

it('replays the same seed, clock and actions and varies the scenario with a different seed', async () => {
  const replay = async (seed: number) => {
    const sim = createSimulation(seed);
    for (let i = 0; i < 8; i++) {
      if (i === 2) await sim.escalateStorm();
      await sim.tick();
    }
    return sim.state;
  };
  const state = await replay(17);
  expect(state).toEqual(await replay(17));
  expect(state.suppliers).not.toEqual((await replay(18)).suppliers);
  expect(new Set(state.events.map((e) => e.id)).size).toBe(state.events.length);
});
it('replaces an active route immediately when escalation floods a crossing ahead', async () => {
  const sim = createSimulation(42),
    before = await sim.tick();
  const order = before.orders.find((o) => o.requestId === 'request-1')!;
  const truck = before.vehicles.find((v) => v.id === order.vehicleId)!;
  const direct = before.routes.find((r) => r.id === truck.routeId)!;
  const after = await sim.escalateStorm();
  const rerouted = after.vehicles.find((v) => v.id === truck.id)!;
  const alternate = after.routes.find((r) => r.id === rerouted.routeId)!;
  expect(after.tick).toBe(before.tick);
  expect(rerouted.position).toEqual(truck.position);
  expect(rerouted.loadKg).toBe(order.weightKg);
  expect(after.hazards.length).toBeGreaterThan(before.hazards.length);
  expect(pathIntersectsAnyHazard(direct.path, after.hazards)).toContain('adyar-crossing');
  expect(pathIntersectsAnyHazard(alternate.path, after.hazards, roadClearanceKmPerLevel)).toEqual(
    [],
  );
  expect(alternate.distanceKm).toBeGreaterThan(direct.distanceKm);
  expect(alternate.avoidedHazardIds).toContain('adyar-crossing');
  expect(
    after.events.some((e) => e.message.includes('Rerouted') && e.data?.orderId === order.id),
  ).toBe(true);
  expect((await sim.tick()).vehicles.find((v) => v.id === truck.id)?.position).toEqual(
    alternate.path[1],
  );
});
it('delivers the requested quantities, conserves stock and releases every truck', async () => {
  const sim = createSimulation(42);
  const initial = sim.state;
  await sim.tick();
  await sim.escalateStorm();
  for (let i = 0; i < 30; i++) await sim.tick();
  const { orders, vehicles, requests, suppliers, routes } = sim.state;
  expect(orders.every((o) => o.stage === 'delivered')).toBe(true);
  for (const r of requests) {
    const lines = orders.filter((o) => o.requestId === r.id).flatMap((o) => o.items);
    for (const { item, qty } of r.items)
      expect(lines.filter((l) => l.item === item).reduce((sum, l) => sum + l.qty, 0)).toBe(qty);
  }
  for (const [i, s] of suppliers.entries()) {
    const inventory = { ...initial.suppliers[i].inventory };
    for (const order of orders.filter((o) => o.supplierId === s.id))
      for (const { item, qty } of order.items) inventory[item] -= qty;
    expect(s.inventory).toEqual(inventory);
  }
  expect(vehicles.every((v) => v.status === 'idle' && v.loadKg === 0 && !v.routeId)).toBe(true);
  expect(routes).toEqual([]);
});
it('publishes immutable snapshots and assigns request IDs and timestamps on the simulation clock', async () => {
  const sim = createSimulation(8),
    first = sim.state,
    copy = structuredClone(first);
  const input = { location: { ...east }, items: request.items, peopleAffected: 5 };
  const added = await sim.addRequest(input);
  input.location.lat = 0;
  expect(added).toMatchObject({ id: 'request-9', createdAt: first.ts, location: east });
  expect(Object.isFrozen(first.suppliers[0].inventory)).toBe(true);
  expect((await sim.tick()).requests.at(-1)).toEqual(added);
  expect(first).toEqual(copy);
  const current = sim.state;
  expect(() => sim.addRequest({ ...input, items: [] })).toThrow();
  expect(sim.state).toBe(current);
});
it('holds an isolated load, retries after water recedes, and delivers it only once', async () => {
  const base = dispatchState();
  const assigned = { ...base, ...(await ruleCoordinator(base)) };
  const storm = { ...assigned, hazards: [flood(), { ...flood(northwest), id: 'second-cut' }] };
  const held = await updateJourneys(
    storm,
    createRoutePlanner(storm.roadGraph, storm.hazards, storm.ts),
    true,
  );
  expect(held.vehicles[0]).toMatchObject({
    position: vehicle.position,
    status: 'blocked',
    loadKg: 3000,
  });
  expect(held.routes).toEqual([]);
  expect(held.orders[0].stage).toBe('delivery');
  const plan = createRoutePlanner(base.roadGraph, [], base.ts);
  const moving = await updateJourneys({ ...assigned, ...held }, plan, true);
  expect(moving.vehicles[0]).toMatchObject({
    position: middle,
    status: 'delivering',
    loadKg: 3000,
  });
  const arrived = await updateJourneys({ ...assigned, ...moving }, plan, true);
  expect(arrived.vehicles[0]).toMatchObject({ position: east, status: 'idle', loadKg: 0 });
  expect((await ruleCoordinator({ ...assigned, ...arrived }, plan)).orders).toMatchObject([
    { stage: 'delivered' },
  ]);
});
it('loads reserved stock at pickup and then follows a separate route to the request', async () => {
  const base = dispatchState({ vehicles: [{ ...vehicle, position: middle }] });
  const assigned = { ...base, ...(await ruleCoordinator(base)) };
  const journey = await updateJourneys(
    assigned,
    createRoutePlanner(base.roadGraph, [], base.ts),
    true,
  );
  expect(journey.orders[0].stage).toBe('delivery');
  expect(journey.vehicles[0]).toMatchObject({
    position: base.suppliers[0].location,
    status: 'delivering',
    loadKg: 3000,
  });
  expect(journey.routes[0].path.at(-1)).toEqual(request.location);
});

it('reports a non-weather incident on a live route, reroutes around it, then clears it', async () => {
  const sim = createSimulation(42);
  const before = await sim.tick();
  const busy = before.routes[0];
  const after = await sim.reportIncident();
  const incident = after.hazards.find((h) => h.id === 'incident-1')!;
  expect(incident).toMatchObject({ name: expect.stringContaining('Building collapse near') });
  expect(pathIntersectsAnyHazard(busy.path, [incident])).toEqual(['incident-1']);
  for (const route of after.routes)
    expect(pathIntersectsAnyHazard(route.path, [incident])).toEqual([]);
  expect(after.events.at(-1)?.message ?? '').toBeTruthy();
  expect(after.events.some((e) => e.message.includes('Building collapse near'))).toBe(true);

  let later = after;
  for (let i = 0; i < 20; i++) later = await sim.tick();
  expect(later.hazards.some((h) => h.id === 'incident-1')).toBe(false);
});

it('stays bounded over a long run: 400 ticks keep the event log capped and routes tidy', async () => {
  const sim = createSimulation(7);
  for (let i = 0; i < 400; i++) await sim.tick();
  const { events, routes, vehicles, tick } = sim.state;
  expect(tick).toBe(400);
  expect(events.length).toBeLessThanOrEqual(250);
  // One live route at most per truck: finished routes are dropped, not accumulated.
  expect(routes.length).toBeLessThanOrEqual(vehicles.length);
}, 60_000);
