import type { Firestore } from '@google-cloud/firestore';
import { expect, it, vi } from 'vitest';
import { agentEvent } from '../src/agents/event.js';
import { FirestoreStore, MemoryStore } from '../src/services/store.js';
import { ts } from './fixtures.js';

function events(n: number) {
  return Array.from({ length: n }, (_, i) =>
    agentEvent(ts, 'coordinator', String(i), 'info', `Event ${i}`),
  );
}
it('returns the most recent in-memory events first, including same-tick events', async () => {
  const store = new MemoryStore();
  const batch = events(3);
  await store.append(batch.slice(0, 2));
  await store.append(batch.slice(2));
  expect(await store.recent(2)).toEqual([batch[2], batch[1]]);
  expect(await store.recent(0)).toEqual([]);
});
it('batches at the Firestore limit, uses valid document IDs, queries recency and upserts order stages', async () => {
  const batch = events(501);
  const query = { get: vi.fn(async () => ({ docs: [{ data: () => ({ event: batch[500] }) }] })) };
  const limit = vi.fn(() => query);
  const collection = { doc: vi.fn((id: string) => id), orderBy: vi.fn(() => ({ limit })) };
  const write = { set: vi.fn(), commit: vi.fn(async () => {}) };
  const db = { collection: vi.fn(() => collection), batch: vi.fn(() => write) };
  const store = new FirestoreStore(db as unknown as Pick<Firestore, 'collection' | 'batch'>);
  await store.append(batch);
  expect(write.commit).toHaveBeenCalledTimes(2);
  expect(write.set).toHaveBeenCalledTimes(501);
  expect(collection.doc.mock.calls.every(([id]) => !id.includes('/'))).toBe(true);
  expect(write.set.mock.calls[0][1].received < write.set.mock.calls[500][1].received).toBe(true);
  expect(await store.recent(1)).toEqual(batch.slice(-1));
  expect(collection.orderBy).toHaveBeenCalledWith('received', 'desc');
  expect(limit).toHaveBeenCalledWith(1);
  expect(db.collection).toHaveBeenCalledWith('events');
  const order = {
    id: 'order-1',
    requestId: 'r',
    supplierId: 's',
    vehicleId: 'v',
    items: [],
    weightKg: 30,
    stage: 'pickup' as const,
  };
  await store.saveOrder(order);
  await store.saveOrder({ ...order, stage: 'delivered' });
  expect(db.collection).toHaveBeenCalledWith('orders');
  expect(write.set.mock.calls[501][0]).toBe(write.set.mock.calls[502][0]);
  expect(write.set.mock.calls[502][1].stage).toBe('delivered');
});
