import { json, Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { BriefingAgent } from '../agents/briefing.js';
import { redactDto } from '../security/redactor.js';
import type { DisasterFeed } from '../services/disasters.js';
import type { Simulation } from '../sim/engine.js';
import { streamHandler } from './stream.js';

const bodyError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  const fieldErrors: Record<string, string[]> = {};
  if (error instanceof z.ZodError) {
    for (const issue of error.issues) {
      const field = issue.path.join('.') || '_root';
      (fieldErrors[field] ??= []).push(issue.message);
    }
  } else if (error instanceof Error && 'type' in error && error.type === 'entity.parse.failed') {
    fieldErrors._root = ['Expected a JSON object'];
  } else {
    next(error);
    return;
  }
  res.status(400).json({ error: 'Invalid request body', fieldErrors });
};

const commandSchema = z.strictObject({});
const emptyCommand: RequestHandler = (req, _res, next) => {
  if (
    req.body !== undefined ||
    Number(req.headers['content-length']) > 0 ||
    req.headers['transfer-encoding']
  ) {
    commandSchema.parse(req.body);
  }
  next();
};

export interface ApiExtras {
  /** Live disasters for the globe (GDACS); cached by the feed itself. */
  disasters: () => Promise<DisasterFeed>;
  /** Commander's briefing: Gemini structured output with a rule-based fallback. */
  briefing: BriefingAgent;
  /** Browser key for the Maps JavaScript API; must be HTTP-referrer restricted. */
  mapsBrowserKey?: string;
}

/** Most open relief requests the simulation will hold; later reports get 429 until some clear. */
export const MAX_OPEN_REQUESTS = 500;

/** The JSON API under /api: read models, the live stream, and rate-limited simulation commands. */
export function apiRouter(sim: Simulation, tickMs: number, extras: ApiExtras) {
  const router = Router();
  router.use(json({ limit: '100kb' }));
  router.get('/status', (_req, res) => {
    res.set('Cache-Control', 'no-store').json(redactDto(sim.status));
  });
  router.get('/stream', streamHandler(sim, tickMs));
  router.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({
      status: 'ok',
      service: 'relief-swarm',
      geminiConfigured: sim.status.gemini !== 'off',
    });
  });
  router.get('/disasters', async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300').json(await extras.disasters());
  });
  // Model-backed, so it gets a tighter budget than the rest of the API.
  const briefingLimit = rateLimit({
    limit: 10,
    windowMs: 60_000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too Many Requests' },
  });
  router.get('/briefing', briefingLimit, async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await extras.briefing(sim.state));
  });
  router.get('/config', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ mapsKey: extras.mapsBrowserKey ?? null });
  });
  router.get('/state', (_req, res) => {
    res.set('Cache-Control', 'no-store').json(redactDto(sim.state));
  });
  // Commands change the shared simulation, so they get a tighter budget than reads.
  const commandLimit = rateLimit({
    limit: 30,
    windowMs: 60_000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too Many Requests' },
  });
  router.post(['/requests', '/sim/{*command}'], commandLimit);
  router.post('/sim/tick', emptyCommand, async (_req, res) => {
    res.json(await sim.tick());
  });
  router.post('/sim/escalate', emptyCommand, async (_req, res) => {
    res.json(await sim.escalateStorm());
  });
  router.post('/sim/incident', emptyCommand, async (_req, res) => {
    res.json(await sim.reportIncident());
  });
  router.post('/requests', async (req, res) => {
    const open = sim.state.requests.filter(
      (r) => !sim.state.orders.some((o) => o.requestId === r.id),
    );
    if (open.length >= MAX_OPEN_REQUESTS) {
      res.status(429).json({ error: 'Too many open relief requests; try again shortly' });
      return;
    }
    res.status(201).json(await sim.addRequest(req.body));
  });
  router.use(['/requests', '/sim'], bodyError);
  router.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });
  return router;
}
