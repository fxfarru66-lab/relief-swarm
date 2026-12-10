import { json, Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { z } from 'zod';
import { createSimulation } from '../sim/engine.js';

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

export function apiRouter(sim = createSimulation(42)) {
  const router = Router();
  router.use(json({ limit: '100kb' }));
  router.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ status: 'ok' });
  });
  router.get('/state', (_req, res) => {
    res.set('Cache-Control', 'no-store').json(sim.state);
  });
  router.post('/sim/tick', emptyCommand, (_req, res) => {
    res.json(sim.tick());
  });
  router.post('/sim/escalate', emptyCommand, (_req, res) => {
    res.json(sim.escalateStorm());
  });
  router.post('/requests', (req, res) => {
    res.status(201).json(sim.addRequest(req.body));
  });
  router.use(['/requests', '/sim'], bodyError);
  router.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });
  return router;
}
