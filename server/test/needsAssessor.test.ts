import { expect, it } from 'vitest';
import { needsAssessor } from '../src/agents/needsAssessor.js';
import { request, ts } from './fixtures.js';

it('weighs people, medical units and whole minutes waiting', () => {
  const ordinary = { ...request, items: [{ item: 'water' as const, qty: 80 }] };
  const older = { ...ordinary, id: 'older', createdAt: '2025-11-15T00:00:00.000Z' };
  const populous = { ...ordinary, id: 'camp', peopleAffected: 160 };
  const { ranked, events } = needsAssessor([ordinary, older, request, populous], ts);
  expect(ranked.map((r) => r.score)).toEqual([10050, 160, 110, 50]);
  expect(events[0].agent).toBe('needsAssessor');
});
it('preserves input order on ties and clamps future waiting time to zero', () => {
  const future = { ...request, id: 'future', createdAt: '2025-11-16T00:00:00.000Z' };
  expect(needsAssessor([future, request], ts).ranked.map((r) => r.request.id)).toEqual([
    'future',
    'clinic',
  ]);
});
