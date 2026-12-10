import { STATUS_CODES } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { readConfig } from './config.js';
import { logger } from './lib/logger.js';
import { apiRouter, type ApiExtras } from './routes/api.js';
import { createBriefingAgent } from './agents/briefing.js';
import { createDisasterFeed } from './services/disasters.js';
import { createGeminiJsonModel, offlineJsonModel } from './services/gemini.js';
import { createServices } from './services/index.js';
import { createSimulation } from './sim/engine.js';

const offlineDisasters = async () => ({
  source: 'unavailable' as const,
  updatedAt: new Date(0).toISOString(),
  events: [],
});

const builtClient = fileURLToPath(new URL('../../client/dist/', import.meta.url));

const handleError: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status = error instanceof Error && 'status' in error ? error.status : 500;
  const code = typeof status === 'number' && status >= 400 && STATUS_CODES[status] ? status : 500;
  if (code >= 500) {
    logger.error({ status: code, method: req.method }, 'Request failed');
  }
  res.status(code).json({ error: STATUS_CODES[code] ?? 'Request failed' });
};

/** Sites the page may load map tiles and the Maps JavaScript API from. */
const MAP_SOURCES = {
  script: ['https://maps.googleapis.com'],
  img: [
    'https://maps.googleapis.com',
    'https://maps.gstatic.com',
    'https://*.googleapis.com',
    'https://tiles.openfreemap.org',
    'https://s3.amazonaws.com',
  ],
  connect: [
    'https://maps.googleapis.com',
    'https://*.googleapis.com',
    'https://tiles.openfreemap.org',
    'https://s3.amazonaws.com',
  ],
};

/** Browser features ReliefSwarm never uses, denied for every origin. */
export const PERMISSIONS_POLICY =
  'camera=(), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=(), geolocation=()';

/** Build the Express app: security headers, rate limits, the API, and the client in production. */
export function createApp(
  config = readConfig(),
  clientDist = builtClient,
  extras: Partial<ApiExtras> = {},
) {
  const app = express();
  if (config.K_SERVICE) app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'", ...MAP_SOURCES.script],
          imgSrc: ["'self'", 'data:', 'blob:', ...MAP_SOURCES.img],
          connectSrc: ["'self'", ...MAP_SOURCES.connect],
          workerSrc: ["'self'", 'blob:'],
        },
      },
    }),
    // Deny powerful browser features the app never uses.
    (_req, res, next) => {
      res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
      next();
    },
    compression(),
  );
  app.use(
    '/api',
    rateLimit({
      limit: 120,
      windowMs: 60_000,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too Many Requests' },
    }),
    cors({ origin: config.ALLOWED_ORIGIN ? [config.ALLOWED_ORIGIN] : false }),
    apiRouter(createSimulation(42, createServices(config)), config.TICK_MS, {
      // Tests never reach GDACS: they stay offline and deterministic without a .env.
      disasters:
        extras.disasters ?? (config.NODE_ENV === 'test' ? offlineDisasters : createDisasterFeed()),
      briefing:
        extras.briefing ??
        createBriefingAgent(
          config.NODE_ENV === 'test' ? offlineJsonModel : createGeminiJsonModel(config),
        ),
      mapsBrowserKey: extras.mapsBrowserKey ?? config.GOOGLE_MAPS_BROWSER_KEY,
    }),
  );

  if (config.NODE_ENV === 'production') {
    // Vite fingerprints everything in /assets, so those files can be cached for a year.
    app.use(
      '/assets',
      express.static(join(clientDist, 'assets'), {
        immutable: true,
        maxAge: '1y',
        fallthrough: false,
      }),
    );
    app.use(express.static(clientDist));
    app.get('/{*path}', (req, res, next) => {
      if (extname(req.path) || !req.accepts('html')) return next();
      res.sendFile(join(clientDist, 'index.html'));
    });
  }
  app.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });
  app.use(handleError);
  return app;
}
