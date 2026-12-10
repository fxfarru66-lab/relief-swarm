import { expect, it } from 'vitest';
import { ruleCoordinator } from '../src/agents/ruleCoordinator.js';
import {
  dispatchState,
  east,
  flood,
  middle,
  northeast,
  request,
  supplier,
  vehicle,
} from './fixtures.js';

it('reserves the urgent request first and selects the nearest idle truck with enough capacity', async () => {
  const low = {
    ...request,
    id: 'low',
    peopleAffected: 1,
    items: [{ item: 'fuel' as const, qty: 1 }],
  };
  const state = dispatchState({
    requests: [low, request],
    vehicles: [
      { ...vehicle, id: 'too-small', capacityKg: 2000 },
      { ...vehicle, id: 'far', position: east },
      vehicle,
    ],
  });
  const result = await ruleCoordinator(state);
  expect(result.orders).toMatchObject([
    { requestId: request.id, vehicleId: vehicle.id, weightKg: 3000, stage: 'delivery' },
  ]);
  expect(result.suppliers[0].inventory.medical).toBe(0);
  expect(result.vehicles[2]).toMatchObject({ loadKg: 3000, status: 'delivering' });
  expect(state.suppliers[0].inventory.medical).toBe(1000);
  expect(
    result.events.find((e) => e.agent === 'ruleCoordinator' && e.kind === 'decision')?.message,
  ).toContain('priority');
});
it('splits a large request across trucks and reserves each unit exactly once', async () => {
  const state = dispatchState({
    vehicles: [
      { ...vehicle, capacityKg: 2400 },
      { ...vehicle, id: 'second', capacityKg: 2100 },
    ],
  });
  const result = await ruleCoordinator(state);
  expect(result.orders.map((o) => o.items[0].qty)).toEqual([800, 200]);
  expect(result.vehicles.map((v) => v.loadKg)).toEqual([2400, 600]);
  expect((await ruleCoordinator({ ...state, ...result })).orders).toEqual(result.orders);
});
it('reserves stock at dispatch but waits for a remote truck to reach its depot before loading', async () => {
  const state = dispatchState({ vehicles: [{ ...vehicle, position: middle }] });
  const result = await ruleCoordinator(state);
  expect(result.orders[0].stage).toBe('pickup');
  expect(result.vehicles[0]).toMatchObject({ position: middle, loadKg: 0, status: 'enroute' });
  expect(result.routes[0].path).toEqual([middle, supplier.location]);
  expect(result.suppliers[0].inventory.medical).toBe(0);
});
it('uses another warehouse when the nearest stocked warehouse is flooded', async () => {
  const alternative = { ...supplier, id: 'alternative', location: northeast };
  const result = await ruleCoordinator(
    dispatchState({
      vehicles: [{ ...vehicle, position: northeast }],
      suppliers: [{ ...supplier, location: middle }, alternative],
      hazards: [flood(middle)],
    }),
  );
  expect(result.orders[0].supplierId).toBe('alternative');
});
it('keeps inventory available when either leg is unreachable or there is no idle truck', async () => {
  for (const state of [
    dispatchState({ hazards: [flood(east)] }),
    dispatchState({ vehicles: [{ ...vehicle, position: middle }], hazards: [flood(middle)] }),
    dispatchState({ vehicles: [{ ...vehicle, status: 'returning' }] }),
  ]) {
    const result = await ruleCoordinator(state);
    expect(result.orders).toEqual([]);
    expect(result.suppliers).toEqual(state.suppliers);
  }
});
