import { expect, it, vi } from 'vitest';
import { readConfig } from '../src/config.js';
import { createServices } from '../src/services/index.js';
import type { GeminiClient } from '../src/services/gemini.js';
import { createSimulation } from '../src/sim/engine.js';
import { logger } from '../src/lib/logger.js';

const config = readConfig({ NODE_ENV: 'test' });

it('serializes concurrent commands, writes orders in order, and keeps ticks independent of slow or failed persistence', async () => {
  const services = createServices(config);
  let resumeWrite!: () => void;
  let resumeWeather!: () => void;
  const slowWeather = new Promise<void>((resolve) => {
    resumeWeather = resolve;
  });
  const slowWrite = new Promise<void>((resolve) => {
    resumeWrite = resolve;
  });
  const logged = vi.spyOn(logger, 'error').mockImplementation(() => {});
  const saved = vi.spyOn(services.store, 'saveOrder');
  vi.spyOn(services.store, 'append').mockImplementationOnce(async () => {
    await slowWrite;
    throw new Error('store offline');
  });
  const weather = {
    ...services.weather,
    async getRainfall(zones: Parameters<typeof services.weather.getRainfall>[0]) {
      await slowWeather;
      return zones;
    },
  };
  const sim = createSimulation(42, { ...services, weather });
  try {
    const tick = sim.tick();
    const { location, items, peopleAffected } = sim.state.requests[0];
    const request = sim.addRequest({ location, items, peopleAffected });
    const secondTick = sim.tick();
    expect(sim.state.tick).toBe(0);
    resumeWeather();
    const [first, added, second] = await Promise.all([tick, request, secondTick]);
    expect(first.tick).toBe(1);
    expect(added.createdAt).toBe(first.ts);
    expect(second).toMatchObject({ tick: 2, requests: expect.arrayContaining([added]) });
    expect(saved).not.toHaveBeenCalled();
    for (let i = 0; i < 12; i++) await sim.tick();
    resumeWrite();
    await vi.waitFor(() =>
      expect(saved.mock.calls.some(([o]) => o.stage === 'delivered')).toBe(true),
    );
    const firstOrder = saved.mock.calls.map(([o]) => o).filter((o) => o.id === 'order-1');
    expect(firstOrder.map((o) => o.stage)).toEqual(['delivery', 'delivered']);
    expect(logged).toHaveBeenCalled();
  } finally {
    resumeWrite();
    logged.mockRestore();
  }
});

it('starts a single decision per tick, skips unchanged demand and responds to a new request', async () => {
  const services = createServices(config);
  const generate = vi.fn<GeminiClient['generate']>(async () => ({
    role: 'model',
    parts: [{ text: 'Awaiting depot confirmation.' }],
  }));
  const sim = createSimulation(42, {
    ...services,
    gemini: { available: true, generate },
    weather: {
      mode: 'sim',
      getRainfall: async (zones) => zones.map((z) => ({ ...z, rainfallMmHr: 12 })),
    },
  });
  await sim.tick();
  await sim.tick();
  expect(generate).toHaveBeenCalledTimes(1);
  const { location, items, peopleAffected } = sim.state.requests[0];
  await sim.addRequest({ location, items, peopleAffected });
  await sim.tick();
  await sim.escalateStorm();
  await sim.escalateStorm();
  expect(generate).toHaveBeenCalledTimes(2);
});

it('safely reroutes immediately and passes escalation context to the next eligible model session', async () => {
  const generate = vi
    .fn<GeminiClient['generate']>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({
      role: 'model',
      parts: [{ text: 'The canal crossing closed, so the truck is using the dry road.' }],
    });
  const sim = createSimulation(42, {
    ...createServices(config),
    gemini: { available: true, generate },
  });
  expect(sim.status.gemini).toBe('standby');
  await sim.tick();
  expect(sim.status.gemini).toBe('fallback');
  const escalated = await sim.escalateStorm();
  expect(escalated.events.some((e) => e.message.includes('Rerouted'))).toBe(true);
  expect(generate).toHaveBeenCalledTimes(1);
  await sim.tick();
  expect(JSON.parse(generate.mock.calls[1][0][0].parts![0].text!).reroutes.join(' ')).toContain(
    'Rerouted',
  );
  expect(sim.status.gemini).toBe('live');
});
