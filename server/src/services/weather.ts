import { z } from 'zod';
import type { WeatherReading } from '../agents/weatherSentinel.js';
import { LruCache } from '../lib/lruCache.js';

export interface WeatherProvider {
  readonly mode: 'sim' | 'live' | 'mixed';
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

/** Create a rainfall provider that uses simulated readings where live data is unavailable. */
export function createWeatherProvider(key?: string, request = fetch): WeatherProvider {
  if (!key) return simulatedWeather;
  let mode: WeatherProvider['mode'] = 'live';
  // One reading per zone centre for five minutes; bounded so it never grows.
  const cache = new LruCache<number>(64, 300_000);
  async function reading(zone: WeatherReading) {
    const { polygon } = zone;
    const lat = polygon.reduce((sum, p) => sum + p.lat, 0) / polygon.length;
    const lng = polygon.reduce((sum, p) => sum + p.lng, 0) / polygon.length;
    const location = `${lat},${lng}`;
    const cached = cache.get(location);
    if (cached !== undefined) return cached;
    const url = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
    url.search = new URLSearchParams({
      key: key!,
      'location.latitude': String(lat),
      'location.longitude': String(lng),
      unitsSystem: 'METRIC',
    }).toString();
    try {
      const res = await request(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return undefined;
      const mm = conditions.parse(await res.json()).precipitation.qpf.quantity;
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
    async getRainfall(zones) {
      const rainfall = await Promise.all(zones.map(reading));
      const live = rainfall.filter((mm) => mm !== undefined).length;
      mode = live === 0 ? 'sim' : live === zones.length ? 'live' : 'mixed';
      return zones.map((zone, i) => ({ ...zone, rainfallMmHr: rainfall[i] ?? zone.rainfallMmHr }));
    },
  };
}
