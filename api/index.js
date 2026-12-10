// Vercel entry point: the same Express app that Cloud Run runs, as one serverless function.
// `npm run build` compiles the server first, so this imports the built output.
import { URL } from 'node:url';
import { createApp } from '../server/dist/app.js';

const app = createApp();
// Vercel's edge proxy sets X-Forwarded-For; trust that one hop for rate limiting.
app.set('trust proxy', 1);

/** Restores the original /api/... path when the rewrite passes it as a query value. */
export default function handler(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const original = url.searchParams.get('__path');
  if (original !== null) {
    url.searchParams.delete('__path');
    if (!url.pathname.startsWith('/api/')) url.pathname = `/api/${original}`;
    req.url = url.pathname + url.search;
  }
  return app(req, res);
}
