import express from 'express';
import http from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { apiRouter, MAX_OPEN_REQUESTS } from '../src/routes/api.js';
import type { Simulation } from '../src/sim/engine.js';
import type { BriefingAgent } from '../src/agents/briefing.js';
import { readConfig } from '../src/config.js';
import type { SimulationState } from '../src/domain/types.js';
import { east } from './fixtures.js';

/** One app per test: offline, deterministic, no .env and no network. */
const app = () => createApp(readConfig({ NODE_ENV: 'test' }));
const disasters = async () => ({ source: 'unavailable' as const, updatedAt: '', events: [] });
const briefing = (async () => {
  throw new Error('not used');
}) as unknown as BriefingAgent;

describe('API integration: the full multi-agent relief workflow', () => {
  it('takes a sanitised request from intake to an assigned, safely routed delivery', async () => {
    const server = app();
    const created = await http(server)
      .post('/api/requests')
      .send({
        location: east,
        items: [{ item: 'water', qty: 30 }],
        peopleAffected: 40,
        note: '<script>alert(1)</script>Family on the roof',
      })
      .expect(201);
    const request = created.body as { id: string; note?: string };
    expect(request.note).toBe('Family on the roof');

    // Each tick runs every agent: weather, fleet, supply, routing, needs and coordination.
    for (let i = 0; i < 6; i++) await http(server).post('/api/sim/tick').send({}).expect(200);

    const { body: state } = (await http(server).get('/api/state').expect(200)) as {
      body: SimulationState;
    };
    const order = state.orders.find((o) => o.requestId === request.id);
    expect(order).toBeDefined();
    const truck = state.vehicles.find((v) => v.id === order?.vehicleId);
    expect(truck).toBeDefined();
    const agents = new Set(state.events.map((e) => e.agent));
    expect(agents.size).toBeGreaterThanOrEqual(3);
    for (const route of state.routes) expect(route.safe).toBe(true);
  });

  it('answers health checks with security headers and no framework fingerprint', async () => {
    const res = await http(app())
      .get('/api/health')
      .expect(200, { status: 'ok', service: 'relief-swarm', geminiConfigured: false });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toContain("object-src 'none'");
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(res.headers['permissions-policy']).toContain('camera=()');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects malformed, oversized and wrongly typed input with 400 and field details', async () => {
    const server = app();
    const bad = await http(server)
      .post('/api/requests')
      .send({ location: { lat: 999, lng: 0 }, items: [], peopleAffected: -1 })
      .expect(400);
    expect(bad.body.error).toBe('Invalid request body');
    expect(Object.keys(bad.body.fieldErrors ?? {})).not.toHaveLength(0);

    await http(server)
      .post('/api/requests')
      .set('content-type', 'application/json')
      .send('{"broken":')
      .expect(400);
    await http(server)
      .post('/api/requests')
      .send({
        ...{ location: east, items: [{ item: 'water', qty: 1 }], peopleAffected: 1 },
        note: 'x'.repeat(200_000),
      })
      .expect((res) => expect([400, 413]).toContain(res.status));
  });

  it('returns JSON 404s for unknown API routes', async () => {
    await http(app()).get('/api/nope').expect(404, { error: 'Not Found' });
  });
});

describe('API integration: abuse limits on the shared simulation', () => {
  it('rate-limits simulation commands at 30 a minute per client', async () => {
    const server = app();
    for (let i = 0; i < 30; i++) await http(server).post('/api/sim/tick').send({}).expect(200);
    const limited = await http(server).post('/api/sim/tick').send({}).expect(429);
    expect(limited.body).toEqual({ error: 'Too Many Requests' });
    // Reads keep working while commands are throttled.
    await http(server).get('/api/health').expect(200);
  });

  it('refuses new relief requests once the open queue is full', async () => {
    const full = {
      state: {
        requests: Array.from({ length: MAX_OPEN_REQUESTS }, (_, i) => ({ id: `request-${i}` })),
        orders: [],
      },
      addRequest: () => {
        throw new Error('must not be called when the queue is full');
      },
    } as unknown as Simulation;
    const server = express().use('/api', apiRouter(full, 1000, { disasters, briefing }));
    const res = await http(server)
      .post('/api/requests')
      .send({ location: east, items: [{ item: 'water', qty: 1 }], peopleAffected: 1 })
      .expect(429);
    expect(res.body.error).toMatch(/too many open relief requests/i);
  });
});
