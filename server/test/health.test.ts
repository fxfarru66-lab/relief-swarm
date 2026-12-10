import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

const origin = 'https://relief.example';
const app = createApp(readConfig({ NODE_ENV: 'test', ALLOWED_ORIGIN: origin }));

describe('health API', () => {
  it('returns JSON with security, rate limit and cache headers', async () => {
    await request(app)
      .get('/api/health')
      .expect('Content-Type', /json/)
      .expect('X-Content-Type-Options', 'nosniff')
      .expect('RateLimit', /r=\d+/)
      .expect('Cache-Control', 'no-store')
      .expect(200, { status: 'ok', service: 'relief-swarm', geminiConfigured: false });
  });

  it('allows the configured browser origin on preflight', async () => {
    await request(app)
      .options('/api/health')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'GET')
      .expect('Access-Control-Allow-Origin', origin)
      .expect(204);
  });

  it('omits CORS permission for an unrelated origin', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://other.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sanitizes JSON parser errors', async () => {
    await request(app)
      .post('/api/health')
      .type('json')
      .send('{broken')
      .expect(400, { error: 'Bad Request' });
  });

  it('rejects JSON over 100kb', async () => {
    await request(app)
      .post('/api/health')
      .send({ text: 'x'.repeat(100 * 1024) })
      .expect(413, { error: 'Payload Too Large' });
  });
});

describe('production client', () => {
  let dist: string;
  const html = '<!doctype html><title>ReliefSwarm</title>';
  beforeAll(async () => {
    dist = await mkdtemp(fileURLToPath(new URL('./client-dist-', import.meta.url)));
    await writeFile(join(dist, 'index.html'), html);
    await writeFile(join(dist, 'app.js'), 'export {}');
  });
  afterAll(async () => {
    if (dist) await rm(dist, { recursive: true, force: true });
  });

  it('serves the built assets and the SPA at a deep link', async () => {
    const prod = createApp(readConfig({ NODE_ENV: 'production' }), dist);
    await request(prod).get('/').expect(200, html);
    await request(prod).get('/app.js').expect(200, 'export {}');
    await request(prod).get('/orders/current').set('Accept', 'text/html').expect(200, html);
    await request(prod)
      .get('/api/health')
      .expect(200, { status: 'ok', service: 'relief-swarm', geminiConfigured: false });
    await request(prod)
      .get('/api/missing')
      .set('Accept', 'text/html')
      .expect(404, { error: 'Not Found' });
    await request(prod).get('/missing.js').expect(404);
  });
});

describe('environment', () => {
  it('defaults to port 8080 and accepts a Cloud Run port override', () => {
    expect(readConfig({}).PORT).toBe(8080);
    expect(readConfig({ PORT: '9000' }).PORT).toBe(9000);
  });

  it.each([
    { PORT: '0' },
    { PORT: 'oops' },
    { TICK_MS: '0' },
    { TICK_MS: '2147483648' },
    { STORE: 'unknown' },
    { WEATHER_MODE: 'unknown' },
    { GOOGLE_GENAI_USE_VERTEXAI: 'maybe' },
    { ALLOWED_ORIGIN: '*' },
    { ALLOWED_ORIGIN: origin + '/path' },
  ])('rejects invalid settings %j', (env) => {
    expect(() => readConfig(env)).toThrow();
  });
});
