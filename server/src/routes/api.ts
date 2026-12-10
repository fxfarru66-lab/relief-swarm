import { json, Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { z } from 'zod';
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
const emptyCommand: RequestHandler = (req, res, next) => {
  if (
    req.body !== undefined ||
    Number(req.headers['content-length']) > 0 ||
    req.headers['transfer-encoding']
  ) {
    commandSchema.parse(req.body);
  }
  next();
};

export function apiRouter(sim: Simulation, tickMs: number) {
  const router = Router();
  router.use(json({ limit: '100kb' }));
  router.get('/status', (_req, res) => {
    res.set('Cache-Control', 'no-store').json(sim.status);
  });
  router.get('/stream', streamHandler(sim, tickMs));
  router.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ status: 'ok' });
  });
  router.get('/state', (_req, res) => {
    res.set('Cache-Control', 'no-store').json(sim.state);
  });
  router.post('/sim/tick', emptyCommand, async (_req, res) => {
    res.json(await sim.tick());
  });
  router.post('/sim/escalate', emptyCommand, async (_req, res) => {
    res.json(await sim.escalateStorm());
  });
  router.post('/requests', async (req, res) => {
    res.status(201).json(await sim.addRequest(req.body));
  });
  router.use(['/requests', '/sim'], bodyError);
  router.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });
  return router;
}
