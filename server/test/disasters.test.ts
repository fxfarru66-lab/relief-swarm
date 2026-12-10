import http from 'supertest';
import { expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { createDisasterFeed, parseGdacs, rankDisasters } from '../src/services/disasters.js';

const point = (type: string, id: number, alert: string, lng: number, lat: number, extra = {}) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: {
    eventtype: type,
    eventid: id,
    name: `${type} event ${id}`,
    alertlevel: alert,
    fromdate: '2026-12-01T00:00:00',
    todate: `2026-12-0${id % 9}T00:00:00`,
    iscurrent: 'true',
    url: { report: `https://www.gdacs.org/report.aspx?eventid=${id}` },
    ...extra,
  },
});

it('keeps one current point per event and drops malformed features', () => {
  const events = parseGdacs({
    features: [
      point('TC', 1, 'Orange', 78.9, 1.4),
      point('TC', 1, 'Orange', 79, 2),
      { geometry: { type: 'Polygon', coordinates: [] }, properties: {} },
      point('FL', 2, 'Green', -79.5, -1.5, { iscurrent: 'false' }),
      { nonsense: true },
    ],
  });
  expect(events).toEqual([
    expect.objectContaining({ id: 'TC-1', kind: 'Tropical cyclone', lat: 1.4, lng: 78.9 }),
  ]);
});

it('ranks red alerts first, then the most recent', () => {
  const [a, b, c] = parseGdacs({
    features: [
      point('EQ', 3, 'Green', 0, 0),
      point('FL', 4, 'Red', 0, 0),
      point('WF', 5, 'Green', 0, 0),
    ],
  });
  expect(rankDisasters([a, b, c]).map((e) => e.id)).toEqual(['FL-4', 'WF-5', 'EQ-3']);
});

it('at the same alert level, puts road-cutting disasters before remote earthquakes', () => {
  const events = parseGdacs({
    features: [
      point('EQ', 8, 'Green', 0, 0),
      point('DR', 7, 'Green', 0, 0),
      point('FL', 1, 'Green', 0, 0),
      point('TC', 2, 'Green', 0, 0),
    ],
  });
  expect(rankDisasters(events).map((e) => e.type)).toEqual(['TC', 'FL', 'EQ', 'DR']);
});

it('caches the feed and degrades to an empty, labelled feed when GDACS is down', async () => {
  const clock = 0;
  const ok = vi.fn(async () => Response.json({ features: [point('VO', 6, 'Orange', 10, 20)] }));
  const feed = createDisasterFeed(ok as unknown as typeof fetch, () => clock);
  expect((await feed()).events.map((e) => e.id)).toEqual(['VO-6']);
  await feed();
  expect(ok).toHaveBeenCalledTimes(6);

  const down = createDisasterFeed((async () => new Response('', { status: 503 })) as typeof fetch);
  expect(await down()).toMatchObject({ source: 'unavailable', events: [] });
});

it('keeps serving the last good feed while GDACS is down', async () => {
  let clock = 0;
  let up = true;
  const request = vi.fn(async () =>
    up
      ? Response.json({ features: [point('TC', 2, 'Red', 80, 13)] })
      : new Response('', { status: 503 }),
  );
  const feed = createDisasterFeed(request as unknown as typeof fetch, () => clock);
  const first = await feed();
  up = false;
  clock += 16 * 60_000; // past the 15-minute cache
  expect(await feed()).toEqual(first);
});

it('serves disasters and the public map config without other secrets', async () => {
  const app = createApp(readConfig({ NODE_ENV: 'test', GEMINI_API_KEY: 'secret' }), undefined, {
    disasters: async () => ({ source: 'gdacs', updatedAt: 'now', events: [] }),
    mapsBrowserKey: 'browser-key',
  });
  await http(app)
    .get('/api/disasters')
    .expect(200, { source: 'gdacs', updatedAt: 'now', events: [] });
  const res = await http(app).get('/api/config').expect(200, { mapsKey: 'browser-key' });
  expect(JSON.stringify(res.body)).not.toContain('secret');
  expect(res.headers['content-security-policy']).toContain('https://maps.googleapis.com');
});

it('treats an empty GDACS answer as unavailable, not as zero disasters', async () => {
  const empty = createDisasterFeed((async () => Response.json({ features: [] })) as typeof fetch);
  expect(await empty()).toMatchObject({ source: 'unavailable', events: [] });
});
