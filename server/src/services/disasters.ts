import { z } from 'zod';

/**
 * Live disasters from GDACS (Global Disaster Alert and Coordination System,
 * UN/EU). Public and keyless. Feeds the globe so it shows what is happening
 * in the real world right now.
 */
export const DISASTER_TYPES = {
  EQ: 'Earthquake',
  TC: 'Tropical cyclone',
  FL: 'Flood',
  VO: 'Volcano',
  WF: 'Wildfire',
  DR: 'Drought',
} as const;
export type DisasterType = keyof typeof DISASTER_TYPES;

export interface Disaster {
  id: string;
  type: DisasterType;
  kind: string;
  name: string;
  alert: 'Green' | 'Orange' | 'Red';
  lat: number;
  lng: number;
  from: string;
  to: string;
  report?: string;
}

export interface DisasterFeed {
  source: 'gdacs' | 'unavailable';
  updatedAt: string;
  events: Disaster[];
}

const feature = z.object({
  geometry: z.object({ type: z.string(), coordinates: z.unknown() }),
  properties: z.object({
    eventtype: z.enum(['EQ', 'TC', 'FL', 'VO', 'WF', 'DR']),
    eventid: z.number(),
    name: z.string(),
    alertlevel: z.enum(['Green', 'Orange', 'Red']),
    fromdate: z.string(),
    todate: z.string(),
    iscurrent: z.union([z.string(), z.boolean()]).optional(),
    url: z.object({ report: z.string().url().optional() }).partial().optional(),
  }),
});
const collection = z.object({ features: z.array(z.unknown()) });
const point = z.tuple([z.number(), z.number()]).rest(z.number());

const ALERT_RANK = { Red: 2, Orange: 1, Green: 0 } as const;
const BASE = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP';
const TTL_MS = 15 * 60_000;

/** Parse one GDACS MAP response: one point per event, current events only. */
export function parseGdacs(body: unknown): Disaster[] {
  const out = new Map<string, Disaster>();
  for (const raw of collection.parse(body).features) {
    const parsed = feature.safeParse(raw);
    if (!parsed.success || parsed.data.geometry.type !== 'Point') continue;
    const coords = point.safeParse(parsed.data.geometry.coordinates);
    if (!coords.success) continue;
    const p = parsed.data.properties;
    if (String(p.iscurrent) === 'false') continue;
    const id = `${p.eventtype}-${p.eventid}`;
    if (out.has(id)) continue;
    out.set(id, {
      id,
      type: p.eventtype,
      kind: DISASTER_TYPES[p.eventtype],
      name: p.name.trim(),
      alert: p.alertlevel,
      lng: coords.data[0],
      lat: coords.data[1],
      from: p.fromdate,
      to: p.todate,
      report: p.url?.report,
    });
  }
  return [...out.values()];
}

/** Events that cut roads and need relief convoys rank above slow or remote ones. */
const TYPE_RANK: Record<DisasterType, number> = { TC: 3, FL: 3, WF: 2, VO: 2, EQ: 1, DR: 0 };

/** Most severe first, then the kind relief logistics handles, then most recent. */
export function rankDisasters(events: Disaster[]) {
  return [...events].sort(
    (a, b) =>
      ALERT_RANK[b.alert] - ALERT_RANK[a.alert] ||
      TYPE_RANK[b.type] - TYPE_RANK[a.type] ||
      b.to.localeCompare(a.to),
  );
}

/** Create a cached GDACS feed that keeps the last successful report available during outages. */
export function createDisasterFeed(request: typeof fetch = fetch, now = () => Date.now()) {
  let cache: { feed: DisasterFeed; expires: number } | undefined;
  let pending: Promise<DisasterFeed> | undefined;
  // The last good feed outlives a GDACS outage; its `updatedAt` shows how old it is.
  let lastGood: DisasterFeed | undefined;

  async function load(): Promise<DisasterFeed> {
    const types = Object.keys(DISASTER_TYPES) as DisasterType[];
    const results = await Promise.allSettled(
      types.map(async (type) => {
        const res = await request(`${BASE}?eventtype=${type}`, {
          signal: AbortSignal.timeout(10_000),
          headers: { accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`GDACS ${res.status}`);
        return parseGdacs(await res.json());
      }),
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const unique = new Map(ok.flatMap((r) => r.value).map((e) => [e.id, e]));
    const events = rankDisasters([...unique.values()]).slice(0, 60);
    // Droughts alone keep GDACS non-empty, so zero events means a partial or failed fetch.
    return {
      source: events.length ? 'gdacs' : 'unavailable',
      updatedAt: new Date(now()).toISOString(),
      events,
    };
  }

  return async function current(): Promise<DisasterFeed> {
    if (cache && cache.expires > now()) return cache.feed;
    pending ??= load().finally(() => (pending = undefined));
    const fresh = await pending;
    if (fresh.source === 'gdacs') lastGood = fresh;
    const feed = fresh.source === 'gdacs' ? fresh : (lastGood ?? fresh);
    // A failed fetch is retried after a minute rather than fifteen.
    cache = { feed, expires: now() + (fresh.source === 'gdacs' ? TTL_MS : 60_000) };
    return feed;
  };
}
