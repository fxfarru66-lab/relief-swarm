import { expect, it } from 'vitest';
import { LruCache } from '../src/lib/lruCache.js';

it('evicts the least recently used entry once full', () => {
  const cache = new LruCache<number>(2, 60_000);
  cache.set('a', 1);
  cache.set('b', 2);
  expect(cache.get('a')).toBe(1); // touching "a" makes "b" the oldest
  cache.set('c', 3);
  expect(cache.size).toBe(2);
  expect(cache.get('b')).toBeUndefined();
  expect(cache.get('a')).toBe(1);
  expect(cache.get('c')).toBe(3);
});

it('expires entries after their time to live', () => {
  let now = 1_000;
  const cache = new LruCache<string>(4, 500, () => now);
  cache.set({ lat: 13, lng: 80 }, 'dry');
  now += 499;
  expect(cache.get({ lat: 13, lng: 80 })).toBe('dry');
  now += 1;
  expect(cache.get({ lat: 13, lng: 80 })).toBeUndefined();
  expect(cache.size).toBe(0);
});

it('keys structured input by a SHA-256 digest and rejects an empty capacity', () => {
  expect(LruCache.key([1, 2])).toMatch(/^[0-9a-f]{64}$/);
  expect(LruCache.key({ a: 1 })).toBe(LruCache.key({ a: 1 }));
  expect(LruCache.key({ a: 1 })).not.toBe(LruCache.key({ a: 2 }));
  expect(() => new LruCache(0, 1)).toThrow(RangeError);
});
