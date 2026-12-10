import { get, type IncomingMessage } from 'node:http';
import { EventEmitter, once } from 'node:events';
import type { Request, Response } from 'express';
import type { AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import http from 'supertest';
import { expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { MAX_STREAMS_PER_CLIENT, streamHandler } from '../src/routes/stream.js';
import { createSimulation } from '../src/sim/engine.js';

async function openStream(url: string) {
  const req = get(url, { headers: { 'Accept-Encoding': 'gzip' } });
  const [response] = (await once(req, 'response')) as [IncomingMessage];
  const chunks = response.setEncoding('utf8')[Symbol.asyncIterator]();
  let buffer = '';
  async function next() {
    while (!buffer.includes('\n\n')) {
      const { value, done } = await chunks.next();
      if (done) throw new Error('Stream closed before next frame');
      buffer += value;
    }
    const end = buffer.indexOf('\n\n');
    const frame = buffer.slice(0, end);
    buffer = buffer.slice(end + 2);
    const [event, data] = frame.split('\n');
    return { event: event.slice(7), data: JSON.parse(data.slice(6)) };
  }
  return { next, close: () => response.destroy() };
}

it('shares two timers across 50 streams, sends a 20-second heartbeat and frees a slot on close', async () => {
  vi.useFakeTimers();
  const sim = createSimulation(42);
  const subscribe = vi.spyOn(sim, 'subscribe');
  const handler = streamHandler(sim, 30000);
  let visitor = 0;
  function connect() {
    const res = Object.assign(new EventEmitter(), {
      writableLength: 0,
      set: vi.fn().mockReturnThis(),
      status: vi.fn().mockReturnThis(),
      write: vi.fn(),
      json: vi.fn(),
    });
    handler({ ip: `10.0.0.${visitor++}` } as Request, res as unknown as Response, vi.fn());
    return res;
  }
  const clients = Array.from({ length: 50 }, connect);
  try {
    expect(connect().status).toHaveBeenCalledWith(503);
    expect(subscribe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(19999);
    expect(clients[0].write).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(clients[0].write).toHaveBeenLastCalledWith(': heartbeat\n\n');
    clients.pop()!.emit('close');
    const replacement = connect();
    clients.push(replacement);
    expect(replacement.write).toHaveBeenCalledWith(expect.stringContaining('event: snapshot'));
    expect(vi.getTimerCount()).toBe(2);
  } finally {
    clients.forEach((res) => res.emit('close'));
    vi.useRealTimers();
  }
});
it('streams an initial snapshot, new events and changed state, then stops after the final disconnect', async () => {
  const server = createApp(readConfig({ NODE_ENV: 'test', TICK_MS: '40' })).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/stream`;
  const api = http(server);
  const clients: Awaited<ReturnType<typeof openStream>>[] = [];
  try {
    expect((await api.get('/api/state')).body.tick).toBe(0);
    const first = await openStream(url);
    clients.push(first);
    const initial = await first.next();
    expect(initial).toMatchObject({ event: 'snapshot', data: { tick: 0, orders: [] } });
    const second = await openStream(url);
    clients.push(second);
    expect((await second.next()).event).toBe('snapshot');
    first.close();
    const events = await second.next(),
      state = await second.next();
    expect(events.event).toBe('events');
    expect(events.data.length).toBeGreaterThan(0);
    expect(
      events.data.some((e: { id: string }) =>
        initial.data.events.some((old: { id: string }) => old.id === e.id),
      ),
    ).toBe(false);
    expect(state.event).toBe('state');
    expect(state.data.tick).toBeGreaterThan(0);
    expect(state.data.roadGraph).toBeUndefined();
    expect(state.data.events).toBeUndefined();
    second.close();
    await delay(100);
    const stopped = (await api.get('/api/state')).body.tick;
    await delay(140);
    expect((await api.get('/api/state')).body.tick).toBe(stopped);
  } finally {
    clients.forEach((client) => client.close());
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

it('limits one client address to five streams and frees a slot when one closes', () => {
  vi.useFakeTimers();
  const handler = streamHandler(createSimulation(42), 30000);
  const open = (ip: string) => {
    const res = Object.assign(new EventEmitter(), {
      writableLength: 0,
      set: vi.fn().mockReturnThis(),
      status: vi.fn().mockReturnThis(),
      write: vi.fn(),
      json: vi.fn(),
    });
    handler({ ip } as Request, res as unknown as Response, vi.fn());
    return res;
  };
  const mine = Array.from({ length: MAX_STREAMS_PER_CLIENT }, () => open('10.1.1.1'));
  try {
    expect(open('10.1.1.1').status).toHaveBeenCalledWith(503);
    const other = open('10.2.2.2');
    expect(other.status).not.toHaveBeenCalled();
    mine.push(other);
    mine[0].emit('close');
    const reopened = open('10.1.1.1');
    mine.push(reopened);
    expect(reopened.status).not.toHaveBeenCalled();
  } finally {
    mine.forEach((res) => res.emit('close'));
    vi.useRealTimers();
  }
});
