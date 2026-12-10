import { afterEach, expect, it, vi } from 'vitest';
import { createOpenMeteoProvider, createWeatherProvider } from '../src/services/weather.js';
import { createScenario, readingsAt } from '../src/sim/scenario.js';

const timeline = createScenario(42).weatherTimeline;
const [zone] = readingsAt(timeline, 0, 0);
afterEach(() => vi.useRealTimers());

it('converts Open-Meteo interval totals to mm/hr at each zone centre and caches dry readings', async () => {
  vi.useFakeTimers();
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ current: { interval: 900, precipitation: 0, rain: 0 } }))
    .mockResolvedValueOnce(
      Response.json({ current: { interval: 900, precipitation: 4.5, rain: 1 } }),
    )
    .mockResolvedValueOnce(
      Response.json({ current: { interval: 1800, precipitation: null, rain: 2 } }),
    );
  const provider = createOpenMeteoProvider(fetcher);
  const [first, second] = readingsAt(timeline, 0, 0);
  const readings = await provider.getRainfall([first, second]);
  expect(readings.map((r) => r.rainfallMmHr)).toEqual([0, 18]);
  expect(provider.mode).toBe('live');
  expect(provider.rainfall).toEqual({ source: 'Open-Meteo', peakMmHr: 18 });
  const url = new URL(String(fetcher.mock.calls[0][0]));
  expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
  expect(url.searchParams.get('current')).toBe('precipitation,rain');
  const centre = (axis: 'lat' | 'lng') =>
    first.polygon.reduce((sum, point) => sum + point[axis], 0) / first.polygon.length;
  expect(Number(url.searchParams.get('latitude'))).toBeCloseTo(centre('lat'), 6);
  expect(Number(url.searchParams.get('longitude'))).toBeCloseTo(centre('lng'), 6);

  vi.advanceTimersByTime(299999);
  expect(await provider.getRainfall([second, first])).toEqual([...readings].reverse());
  expect(fetcher).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(1);
  expect((await provider.getRainfall([first]))[0].rainfallMmHr).toBe(4);
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it.each([
  new Response(null, { status: 429 }),
  new Response('invalid JSON'),
  Response.json({ current: { interval: 0, precipitation: 3 } }),
  Response.json({ current: { interval: 900, precipitation: null, rain: null } }),
  Response.json({ current: { interval: 900, precipitation: -1 } }),
  Response.json({
    current_units: { interval: 'seconds', precipitation: 'inch' },
    current: { interval: 900, precipitation: 1 },
  }),
])('uses simulated rainfall when the Open-Meteo response is unusable (%#)', async (response) => {
  const provider = createOpenMeteoProvider(vi.fn<typeof fetch>().mockResolvedValue(response));
  expect(await provider.getRainfall([zone])).toEqual([zone]);
  expect(provider.mode).toBe('sim');
  expect(provider.rainfall).toBeUndefined();
});

it('uses an eight-second timeout and only includes reporting zones in the live peak', async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ current: { interval: 900, precipitation: 0 } }))
    .mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
            once: true,
          }),
        ),
    )
    .mockRejectedValue(new Error('offline'));
  try {
    const [first, second] = readingsAt(timeline, 0, 0);
    const provider = createOpenMeteoProvider(fetcher);
    const pending = provider.getRainfall([first, second]);
    expect(timeout).toHaveBeenCalledWith(8000);
    controller.abort();
    expect(await pending).toEqual([{ ...first, rainfallMmHr: 0 }, second]);
    expect(provider.mode).toBe('mixed');
    expect(provider.rainfall?.peakMmHr).toBe(0);
    expect(await provider.getRainfall([second])).toEqual([second]);
    expect(provider.mode).toBe('sim');
    expect(provider.rainfall).toBeUndefined();
  } finally {
    timeout.mockRestore();
  }
});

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
