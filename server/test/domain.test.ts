import { expect, it } from 'vitest';
import {
  hazardZoneSchema,
  requestInputSchema,
  supplierSchema,
  vehicleSchema,
} from '../src/domain/types.js';
import { createRng } from '../src/lib/rng.js';
import { agentEvent } from '../src/agents/event.js';
import { agentEventSchema } from '../src/domain/types.js';
import { east, flood, supplier, ts, vehicle } from './fixtures.js';

it('rejects overweight trucks, invalid severity and incomplete inventories', () => {
  expect(vehicleSchema.safeParse({ ...vehicle, loadKg: 5001 }).success).toBe(false);
  for (const capacityKg of [1999, 8001])
    expect(vehicleSchema.safeParse({ ...vehicle, capacityKg }).success).toBe(false);
  expect(hazardZoneSchema.safeParse({ ...flood(), severity: 6 }).success).toBe(false);
  expect(supplierSchema.safeParse({ ...supplier, inventory: { medical: 4 } }).success).toBe(false);
});
it('rejects duplicate supply lines and unknown request properties', () => {
  const line = { item: 'water', qty: 1 },
    input = { location: east, items: [line], peopleAffected: 1 };
  expect(requestInputSchema.safeParse({ ...input, items: [line, line] }).success).toBe(false);
  expect(requestInputSchema.safeParse({ ...input, id: 'override' }).success).toBe(false);
});
it('replays unsigned RNG sequences in the half-open unit interval', () => {
  const sample = (seed: number) => Array.from({ length: 40 }, createRng(seed));
  expect(sample(-1)).toEqual(sample(0xffffffff));
  expect(sample(7)).not.toEqual(sample(8));
  expect(sample(7).every((x) => x >= 0 && x < 1)).toBe(true);
});
it('produces deterministic schema-valid agent events', () => {
  const emit = () =>
    agentEvent(ts, 'fleetTracker', 'truck', 'info', 'Tracking', { vehicleId: 'truck' });
  expect(emit()).toEqual(emit());
  expect(agentEventSchema.parse(emit()).data).toEqual({ vehicleId: 'truck' });
});
