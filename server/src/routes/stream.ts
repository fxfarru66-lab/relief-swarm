import type { RequestHandler, Response } from 'express';
import { logger } from '../lib/logger.js';
import type { Simulation } from '../sim/engine.js';

/** Server-sent events: a snapshot, then state diffs each tick, with heartbeat and backpressure. */
export function streamHandler(sim: Simulation, tickMs: number): RequestHandler {
  const clients = new Set<Response>();
  let ticker: NodeJS.Timeout, heartbeat: NodeJS.Timeout, unsubscribe: () => void;
  let advancing = false;
  function broadcast(frame: string) {
    for (const res of clients) {
      if (res.writableLength > 1024 * 1024) res.destroy();
      else res.write(frame);
    }
  }
  function frame(event: string, data: unknown) {
    return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  }
  return (_req, res) => {
    if (clients.size >= 50) {
      res.status(503).set('Retry-After', '20').json({ error: 'Stream capacity reached' });
      return;
    }
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    clients.add(res);
    res.on('close', () => {
      clients.delete(res);
      if (!clients.size) {
        clearInterval(ticker);
        clearInterval(heartbeat);
        unsubscribe();
      }
    });
    if (clients.size === 1) {
      unsubscribe = sim.subscribe((change) =>
        broadcast(frame('events', change.events) + frame('state', change.state)),
      );
      heartbeat = setInterval(() => broadcast(': heartbeat\n\n'), 20000);
      ticker = setInterval(async () => {
        if (advancing) return;
        advancing = true;
        try {
          await sim.tick(() => clients.size > 0);
        } catch {
          logger.error('Automatic simulation tick failed');
        } finally {
          advancing = false;
        }
      }, tickMs);
    }
    res.write(frame('snapshot', sim.state));
  };
}
