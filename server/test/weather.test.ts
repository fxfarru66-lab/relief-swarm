import { afterEach, expect, it, vi } from 'vitest';
import { createWeatherProvider } from '../src/services/weather.js';
import { createScenario, readingsAt } from '../src/sim/scenario.js';

const timeline = createScenario(42).weatherTimeline;
const [zone] = readingsAt(timeline, 0, 0);
afterEach(() => vi.useRealTimers());

it('uses metric precipitation, caches a location for five minutes, and refreshes at expiry', async () => {
  vi.useFakeTimers();
  const fetcher = vi
    .fn<typeof fetch>()
    .mockImplementation(async () =>
      Response.json({ precipitation: { qpf: { quantity: 37, unit: 'MILLIMETERS' } } }),
    );
  const weather = createWeatherProvider('mock', fetcher);
  expect((await weather.getRainfall([zone]))[0]).toEqual({ ...zone, rainfallMmHr: 37 });
  const url = new URL(String(fetcher.mock.calls[0][0]));
  expect(url.origin + url.pathname).toBe(
    'https://weather.googleapis.com/v1/currentConditions:lookup',
  );
  expect(Number(url.searchParams.get('location.latitude'))).toBeCloseTo(zone.polygon[0].lat, 1);
  expect(url.searchParams.get('location.longitude')).toBeTruthy();
  vi.advanceTimersByTime(299999);
  expect((await weather.getRainfall([zone]))[0].rainfallMmHr).toBe(37);
  expect(fetcher).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  await weather.getRainfall([zone]);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('falls back to the current timeline on HTTP errors, invalid responses and a missing key', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ precipitation: { probability: { percent: 90 } } }));
  const provider = createWeatherProvider('mock', fetcher);
  expect(await provider.getRainfall([zone])).toEqual([zone]);
  expect(provider.mode).toBe('sim');
  const [next] = readingsAt(timeline, 1, 1);
  expect(await provider.getRainfall([next])).toEqual([next]);
  expect(await createWeatherProvider(undefined, fetcher).getRainfall([next])).toEqual([next]);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it('aborts a slow lookup with the four-second deadline and returns the scenario rainfall', async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  try {
    const fetcher = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
            once: true,
          });
        }),
    );
    const result = createWeatherProvider('mock', fetcher).getRainfall([zone]);
    expect(timeout).toHaveBeenCalledWith(4000);
    controller.abort();
    expect(await result).toEqual([zone]);
  } finally {
    timeout.mockRestore();
  }
});
