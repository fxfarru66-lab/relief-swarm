import http from 'supertest';
import { expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import {
  agentEventSchema,
  hazardZoneSchema,
  reliefRequestSchema,
  routeSchema,
  supplierSchema,
  vehicleSchema,
  type SimulationState,
} from '../src/domain/types.js';
import { east } from './fixtures.js';

const app = () => createApp(readConfig({ NODE_ENV: 'test' }));
const input = { location: east, items: [{ item: 'water', qty: 4 }], peopleAffected: 3 };

it('reports configured integrations and omits credentials', async () => {
  await http(app())
    .get('/api/status')
    .expect(200, { gemini: 'off', weather: 'sim', routes: 'graph', store: 'memory' });
  const configured = createApp(
    readConfig({
      NODE_ENV: 'test',
      GEMINI_API_KEY: 'mock',
      GOOGLE_MAPS_API_KEY: 'mock',
      WEATHER_MODE: 'live',
      STORE: 'firestore',
    }),
  );
  await http(configured).get('/api/status').expect(200, {
    gemini: 'standby',
    weather: 'sim',
    routes: 'google-routes',
    store: 'memory',
  });
});

it('reports live Open-Meteo rainfall after a keyless production tick', async () => {
  const fetcher = vi.fn<typeof fetch>(async () =>
    Response.json({ current: { interval: 900, precipitation: 3, rain: 1 } }),
  );
  vi.stubGlobal('fetch', fetcher);
  try {
    const api = http(createApp(readConfig({ NODE_ENV: 'production' })));
    const state = (await api.post('/api/sim/tick').expect(200)).body as SimulationState;
    expect(state.hazards[0].cause).toContain('12 mm/hr');
    expect((await api.get('/api/status').expect(200)).body).toMatchObject({
      weather: 'live',
      rainfall: { source: 'Open-Meteo', peakMmHr: 12 },
    });
    expect(
      fetcher.mock.calls.every(([url]) => new URL(String(url)).hostname === 'api.open-meteo.com'),
    ).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('serves a complete seeded Chennai snapshot and valid domain records', async () => {
  const api = http(app());
  const state: SimulationState = (
    await api.get('/api/state').expect(200).expect('Cache-Control', 'no-store')
  ).body;
  expect(state).toMatchObject({ tick: 0, stormLevel: 0, orders: [], routes: [] });
  expect(state.suppliers).toHaveLength(4);
  expect(state.vehicles).toHaveLength(6);
  expect(state.vehicles.every((v) => v.capacityKg >= 2000 && v.capacityKg <= 8000)).toBe(true);
  expect(state.requests.every((r) => r.items.every((line) => line.qty >= 100))).toBe(true);
  expect(state.requests).toHaveLength(8);
  expect(state.roadGraph.nodes).toHaveLength(30);
  expect(state.roadGraph.edges.length).toBeGreaterThan(30);
  for (const pair of state.roadGraph.edges) {
    expect(pair).toHaveLength(2);
    for (const p of pair) expect(state.roadGraph.nodes).toContainEqual(p);
  }
  vehicleSchema.array().parse(state.vehicles);
  supplierSchema.array().parse(state.suppliers);
  reliefRequestSchema.array().parse(state.requests);
  hazardZoneSchema.array().nonempty().parse(state.hazards);
  agentEventSchema.array().nonempty().parse(state.events);
});
it('updates shared app state through all three POST endpoints', async () => {
  const api = http(app());
  const created = (
    await api
      .post('/api/requests')
      .send({ ...input, note: '  Clinic  ' })
      .expect(201)
  ).body;
  expect(reliefRequestSchema.parse(created)).toMatchObject({
    ...input,
    id: 'request-9',
    note: 'Clinic',
  });
  const tick = (await api.post('/api/sim/tick').expect(200)).body;
  expect(tick.tick).toBe(1);
  expect(tick.requests.at(-1)).toEqual(created);
  routeSchema.array().nonempty().parse(tick.routes);
  const storm = (await api.post('/api/sim/escalate').send({}).expect(200)).body;
  expect(storm.stormLevel).toBe(1);
  expect((await api.get('/api/state').expect(200)).body).toEqual(storm);
  expect((await http(app()).get('/api/state')).body.requests).toHaveLength(8);
});
it.each([
  [{ ...input, location: { lat: 91, lng: 181 } }, 'location.lat'],
  [{ ...input, items: [{ item: 'other', qty: 0 }] }, 'items.0.item'],
  [{ ...input, items: [{ item: 'water', qty: 1.5 }] }, 'items.0.qty'],
  [{ ...input, items: [] }, 'items'],
  [{ ...input, peopleAffected: 0 }, 'peopleAffected'],
  [{ ...input, note: 'x'.repeat(501) }, 'note'],
  [{ ...input, id: 'user-supplied' }, '_root'],
] as const)('rejects invalid relief requests with field errors (%s)', async (body, field) => {
  const api = http(app());
  const res = await api.post('/api/requests').send(body).expect(400);
  expect(res.body.fieldErrors[field]).toBeDefined();
  expect((await api.get('/api/state')).body.requests).toHaveLength(8);
});
it('rejects unexpected simulation command fields before changing state', async () => {
  const api = http(app());
  for (const path of ['tick', 'escalate', 'incident'])
    await api
      .post('/api/sim/' + path)
      .send({ seed: 7 })
      .expect(400);
  expect((await api.get('/api/state')).body).toMatchObject({ tick: 0, stormLevel: 0 });
});

it('returns a root field error for malformed JSON and rejects unparsed command bodies', async () => {
  const api = http(app());
  const broken = await api.post('/api/requests').type('json').send('{broken').expect(400);
  expect(broken.body.fieldErrors._root).toEqual(['Expected a JSON object']);
  await api.post('/api/sim/tick').type('text/plain').send('advance').expect(400);
  expect((await api.get('/api/state')).body).toMatchObject({
    tick: 0,
    requests: expect.any(Array),
  });
});
it('stores relief notes as plain text, with markup and control characters removed', async () => {
  const res = await http(app())
    .post('/api/requests')
    .send({ ...input, note: '<script>alert(1)</script><b>Clinic</b>\u0007 roof' })
    .expect(201);
  expect(res.body.note).toBe('Clinic roof');
});
