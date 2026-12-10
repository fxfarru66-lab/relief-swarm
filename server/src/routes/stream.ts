import type { RequestHandler, Response } from 'express';
import { logger } from '../lib/logger.js';
import { redactDto } from '../security/redactor.js';
import type { Simulation } from '../sim/engine.js';

/** Most open streams in total, and from one client address. */
export const MAX_STREAMS = 50;
export const MAX_STREAMS_PER_CLIENT = 5;

/** Server-sent events: a snapshot, then state diffs each tick, with heartbeat and backpressure. */
export function streamHandler(sim: Simulation, tickMs: number): RequestHandler {
  const clients = new Set<Response>();
  // Connections per client address, so one visitor cannot take every slot.
  const perClient = new Map<string, number>();
  let ticker: NodeJS.Timeout | undefined;
  let heartbeat: NodeJS.Timeout | undefined;
  let unsubscribe: (() => void) | undefined;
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
  return (req, res) => {
    const address = req.ip ?? 'unknown';
    const open = perClient.get(address) ?? 0;
    if (clients.size >= MAX_STREAMS || open >= MAX_STREAMS_PER_CLIENT) {
      res.status(503).set('Retry-After', '20').json({ error: 'Stream capacity reached' });
      return;
    }
    perClient.set(address, open + 1);
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    clients.add(res);
    res.on('close', () => {
      clients.delete(res);
      const left = (perClient.get(address) ?? 1) - 1;
      if (left > 0) perClient.set(address, left);
      else perClient.delete(address);
      if (!clients.size) {
        clearInterval(ticker);
        clearInterval(heartbeat);
        unsubscribe?.();
        unsubscribe = undefined;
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
    res.write(frame('snapshot', redactDto(sim.state)));
  };
}
