import { createHash } from 'node:crypto';

/**
 * Bounded least-recently-used cache with a per-entry time to live. Keys are hashed
 * with SHA-256 so callers can key on any JSON-able input (coordinates, payloads).
 * Get and set are O(1): a Map keeps insertion order, so the first key is the oldest.
 */
export class LruCache<T> {
  readonly #entries = new Map<string, { value: T; expires: number }>();

  constructor(
    readonly maxEntries: number,
    readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {
    if (maxEntries < 1) throw new RangeError('maxEntries must be at least 1');
  }

  static key(input: unknown) {
    return createHash('sha256').update(JSON.stringify(input)).digest('hex');
  }

  get size() {
    return this.#entries.size;
  }

  get(input: unknown): T | undefined {
    const key = LruCache.key(input);
    const entry = this.#entries.get(key);
    if (!entry) return undefined;
    this.#entries.delete(key);
    if (entry.expires <= this.now()) return undefined;
    this.#entries.set(key, entry);
    return entry.value;
  }

  set(input: unknown, value: T) {
    const key = LruCache.key(input);
    this.#entries.delete(key);
    this.#entries.set(key, { value, expires: this.now() + this.ttlMs });
    while (this.#entries.size > this.maxEntries) {
      const oldest = this.#entries.keys().next();
      if (oldest.done) break;
      this.#entries.delete(oldest.value);
    }
  }
}
