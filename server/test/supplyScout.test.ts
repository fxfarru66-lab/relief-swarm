import { expect, it } from 'vitest';
import { supplyScout } from '../src/agents/supplyScout.js';
import { east, request, supplier, ts } from './fixtures.js';

it('ranks partial and full offers by distance and reports only available quantities', () => {
  const nearby = {
    ...supplier,
    id: 'near',
    location: east,
    inventory: { ...supplier.inventory, medical: 4 },
  };
  const empty = { ...supplier, id: 'empty', inventory: { ...supplier.inventory, medical: 0 } };
  const { offers, events } = supplyScout(request, [supplier, empty, nearby], ts);
  expect(offers.map((o) => [o.supplier.id, o.complete, o.items])).toEqual([
    ['near', false, [{ item: 'medical', qty: 4 }]],
    ['depot', true, request.items],
  ]);
  expect(nearby.inventory.medical).toBe(4);
  expect(events[0].message).toContain('identified available supplies');
});
it('omits out-of-stock lines in a multi-item request', () => {
  const multi = { ...request, items: [...request.items, { item: 'fuel' as const, qty: 2 }] };
  expect(supplyScout(multi, [supplier], ts).offers[0]).toMatchObject({
    complete: false,
    items: request.items,
  });
});
