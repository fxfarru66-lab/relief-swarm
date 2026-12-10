import { z } from 'zod';
import {
  createRoutePlanner,
  maxConnectorKm,
  routeDecision,
  type PlanRoute,
} from '../agents/routePlanner.js';
import type { LatLng, Route, SimulationState } from '../domain/types.js';
import {
  haversineKm,
  pathIntersectsAnyHazard,
  roadClearanceKmPerLevel,
  samePosition,
} from '../lib/geo.js';
import { LruCache } from '../lib/lruCache.js';
import { decodePolyline } from '../lib/polyline.js';

type Alternative = Pick<Route, 'path' | 'distanceKm' | 'etaMin'>;
export interface RoutesProvider {
  computeAlternatives(origin: LatLng, dest: LatLng): Promise<Alternative[]>;
}
export const graphRoutes: RoutesProvider = { computeAlternatives: async () => [] };
const alternative = z.object({
  distanceMeters: z.number().positive(),
  duration: z.string().regex(/^\d+(?:\.\d+)?s$/),
  polyline: z.object({ encodedPolyline: z.string().min(1) }),
});
const waypoint = ({ lat, lng }: LatLng) => ({
  location: { latLng: { latitude: lat, longitude: lng } },
});

/** Create a provider for Google driving routes when an API key is available. */
export function createRoutesProvider(key?: string, request = fetch): RoutesProvider {
  if (!key) return graphRoutes;
  let retryAfter = 0;
  // Trucks re-plan the same depot-to-request legs every tick; reuse Google's answer.
  const recent = new LruCache<Alternative[]>(256, 120_000);
  return {
    async computeAlternatives(origin, dest) {
      // Round to ~11 m so a truck that has crept a few metres still reuses the answer.
      const cacheKey = [origin, dest].map(({ lat, lng }) => [lat.toFixed(4), lng.toFixed(4)]);
      const cached = recent.get(cacheKey);
      if (cached) return cached;
      if (Date.now() < retryAfter) return [];
      try {
        const res = await request('https://routes.googleapis.com/directions/v2:computeRoutes', {
          method: 'POST',
          signal: AbortSignal.timeout(4000),
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': key,
            'X-Goog-FieldMask':
              'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
          },
          body: JSON.stringify({
            origin: waypoint(origin),
            destination: waypoint(dest),
            travelMode: 'DRIVE',
            computeAlternativeRoutes: true,
          }),
        });
        if (!res.ok) {
          if ([401, 403, 429].includes(res.status) || res.status >= 500)
            retryAfter = Date.now() + 30000;
          return [];
        }
        const payload = z.object({ routes: z.array(z.unknown()) }).parse(await res.json());
        const found = payload.routes.flatMap((raw) => {
          const result = alternative.safeParse(raw);
          if (!result.success) return [];
          const { distanceMeters, duration, polyline } = result.data;
          try {
            const points = decodePolyline(polyline.encodedPolyline);
            if (points.length < 2) return [];
            const path = [origin, ...points, dest].filter(
              (p, i, all) => !i || !samePosition(p, all[i - 1]),
            );
            const approach = haversineKm(origin, points[0]);
            const exit = haversineKm(points[points.length - 1], dest);
            if (Math.max(approach, exit) > maxConnectorKm) return [];
            return [
              {
                path,
                distanceKm: distanceMeters / 1000 + approach + exit,
                etaMin: parseFloat(duration) / 60,
              },
            ];
          } catch {
            return [];
          }
        });
        if (found.length) recent.set(cacheKey, found);
        return found;
      } catch {
        retryAfter = Date.now() + 30000;
        return [];
      }
    },
  };
}

// Scope the cache to one hazard snapshot. Candidate IDs belong to the caller, not the cache.
/** Choose the fastest safe provider route, falling back to the local road graph. */
export function serviceRoutePlanner(state: SimulationState, provider: RoutesProvider): PlanRoute {
  const { hazards, ts } = state;
  const graph = createRoutePlanner(state.roadGraph, hazards, ts);
  if (provider === graphRoutes) return graph;
  const cache = new Map<string, Promise<Omit<Route, 'id'> | null>>();
  async function choose(from: LatLng, to: LatLng) {
    const alternatives = await provider.computeAlternatives(from, to);
    const avoided = new Set<string>();
    let chosen: Alternative | undefined;
    for (const candidate of alternatives) {
      const blocked = pathIntersectsAnyHazard(candidate.path, hazards, roadClearanceKmPerLevel);
      if (blocked.length) blocked.forEach((id) => avoided.add(id));
      else if (!chosen || candidate.etaMin < chosen.etaMin) chosen = candidate;
    }
    if (chosen)
      return {
        ...chosen,
        safe: true,
        source: 'google-routes' as const,
        avoidedHazardIds: [...avoided],
      };
    const fallback = graph(from, to, 'graph').route;
    return (
      fallback && {
        ...fallback,
        avoidedHazardIds: [...new Set([...avoided, ...fallback.avoidedHazardIds])],
      }
    );
  }
  return async (from, to, id) => {
    if (samePosition(from, to)) return graph(from, to, id);
    const key = JSON.stringify([from, to]);
    if (!cache.has(key)) cache.set(key, choose(from, to));
    const route = await cache.get(key);
    return routeDecision(route ? { ...route, id } : null, hazards, ts, id);
  };
}
