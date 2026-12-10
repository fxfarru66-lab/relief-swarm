import { z } from 'zod';
import type { WeatherReading } from '../agents/weatherSentinel.js';
import { LruCache } from '../lib/lruCache.js';

export interface WeatherProvider {
  readonly mode: 'sim' | 'live' | 'mixed';
  readonly rainfall?: { source: 'Google Weather' | 'Open-Meteo'; peakMmHr: number };
  getRainfall(zones: WeatherReading[]): Promise<WeatherReading[]>;
}

export const simulatedWeather: WeatherProvider = {
  mode: 'sim',
  getRainfall: async (zones) => zones,
};

const conditions = z.object({
  precipitation: z.object({
    qpf: z.object({ quantity: z.number().nonnegative(), unit: z.literal('MILLIMETERS') }),
  }),
});

function cachedWeather(
  source: NonNullable<WeatherProvider['rainfall']>['source'],
  lookup: (lat: number, lng: number) => Promise<number>,
): WeatherProvider {
  let mode: WeatherProvider['mode'] = 'live';
  let rainfall: WeatherProvider['rainfall'];
  // One reading per zone centre for five minutes; bounded so it never grows.
  const cache = new LruCache<number>(64, 300_000);
  async function reading(zone: WeatherReading) {
    const { polygon } = zone;
    const lat = polygon.reduce((sum, p) => sum + p.lat, 0) / polygon.length;
    const lng = polygon.reduce((sum, p) => sum + p.lng, 0) / polygon.length;
    const location = `${lat},${lng}`;
    const cached = cache.get(location);
    if (cached !== undefined) return cached;
    try {
      const mm = await lookup(lat, lng);
      cache.set(location, mm);
      return mm;
    } catch {
      return undefined;
    }
  }
  return {
    get mode() {
      return mode;
    },
    get rainfall() {
      return rainfall;
    },
    async getRainfall(zones) {
      const readings = await Promise.all(zones.map(reading));
      const live = readings.filter((mm) => mm !== undefined);
      mode = live.length === 0 ? 'sim' : live.length === zones.length ? 'live' : 'mixed';
      rainfall = live.length ? { source, peakMmHr: Math.max(...live) } : undefined;
      return zones.map((zone, i) => ({ ...zone, rainfallMmHr: readings[i] ?? zone.rainfallMmHr }));
    },
  };
}

export function createWeatherProvider(key?: string, request = fetch): WeatherProvider {
  if (!key) return simulatedWeather;
  return cachedWeather('Google Weather', async (lat, lng) => {
    const url = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
    url.search = new URLSearchParams({
      key,
      'location.latitude': String(lat),
      'location.longitude': String(lng),
      unitsSystem: 'METRIC',
    }).toString();
    const res = await request(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error('Google Weather lookup failed');
    return conditions.parse(await res.json()).precipitation.qpf.quantity;
  });
}

const openMeteoConditions = z.object({
  current_units: z
    .object({
      interval: z.literal('seconds'),
      precipitation: z.literal('mm').optional(),
      rain: z.literal('mm').optional(),
    })
    .optional(),
  current: z.object({
    interval: z.number().int().positive(),
    precipitation: z.number().nonnegative().nullish(),
    rain: z.number().nonnegative().nullish(),
  }),
});

export function createOpenMeteoProvider(request = fetch): WeatherProvider {
  return cachedWeather('Open-Meteo', async (lat, lng) => {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
      current: 'precipitation,rain',
      precipitation_unit: 'mm',
    }).toString();
    const res = await request(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error('Open-Meteo lookup failed');
    const { current } = openMeteoConditions.parse(await res.json());
    // Total precipitation includes rain and showers accumulated over the reported interval.
    const mm = current.precipitation ?? current.rain;
    if (mm == null) throw new Error('Open-Meteo rainfall missing');
    return (mm * 3600) / current.interval;
  });
}
