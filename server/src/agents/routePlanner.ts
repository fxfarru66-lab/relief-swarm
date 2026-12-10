import type { HazardZone, LatLng, RoadGraph, Route } from '../domain/types.js';
import {
  haversineKm,
  pathIntersectsAnyHazard,
  pathLengthKm,
  roadClearanceKmPerLevel,
  samePosition,
} from '../lib/geo.js';
import { tickMinutes } from '../sim/scenario.js';
import { agentEvent } from './event.js';

interface Edge {
  to: number;
  km: number;
  blocked: boolean;
}

const coordinateKey = ({ lat, lng }: LatLng) => `${lat},${lng}`;
// Only serve off-road destinations within a last-mile connection of the simulated network.
export const maxConnectorKm = 1.5;
/** Kilometres per degree of latitude, for the degree-box prefilter before haversine. */
const KM_PER_DEGREE = 111.32;

function shortestPath(
  nodes: LatLng[],
  neighbors: Edge[][],
  start: number,
  goal: number,
  avoidFloods: boolean,
) {
  const open = new Set([start]);
  const previous = new Map<number, number>();
  const cost = new Map([[start, 0]]);
  const estimate = new Map([[start, haversineKm(nodes[start], nodes[goal])]]);
  while (open.size) {
    let current = start;
    let best = Infinity;
    for (const index of open) {
      const guess = estimate.get(index) ?? Infinity;
      if (guess < best) {
        best = guess;
        current = index;
      }
    }
    if (current === goal) {
      const path = [goal];
      while (current !== start) {
        // Every settled node except the start has a predecessor.
        current = previous.get(current) ?? start;
        path.push(current);
      }
      return path.reverse().map((index) => nodes[index]);
    }
    open.delete(current);
    for (const edge of neighbors[current]) {
      if (avoidFloods && edge.blocked) continue;
      const km = (cost.get(current) ?? Infinity) + edge.km;
      if (km >= (cost.get(edge.to) ?? Infinity)) continue;
      previous.set(edge.to, current);
      cost.set(edge.to, km);
      estimate.set(edge.to, km + haversineKm(nodes[edge.to], nodes[goal]));
      open.add(edge.to);
    }
  }
  return null;
}

// Compile road closures once per weather update for all dispatch and rerouting decisions.
/** Build a planner that finds safe paths through the road graph for the current hazards. */
export function createRoutePlanner(graph: RoadGraph, hazards: readonly HazardZone[], ts: string) {
  const { nodes, edges } = graph;
  const indexByPosition = new Map(nodes.map((point, i) => [coordinateKey(point), i]));
  const neighbors: Edge[][] = nodes.map(() => []);
  const closures = (path: LatLng[]) =>
    pathIntersectsAnyHazard(path, hazards, roadClearanceKmPerLevel);
  for (const [a, b] of edges) {
    const start = indexByPosition.get(coordinateKey(a));
    const end = indexByPosition.get(coordinateKey(b));
    if (start === undefined || end === undefined) continue;
    const km = haversineKm(a, b);
    const blocked = closures([a, b]).length > 0;
    neighbors[start].push({ to: end, km, blocked });
    neighbors[end].push({ to: start, km, blocked });
  }
  function anchor(point: LatLng) {
    const exact = indexByPosition.get(coordinateKey(point));
    if (exact !== undefined) return exact;
    let nearest = -1,
      best = Infinity;
    // Cheap degree box first: skip the trigonometry for nodes that cannot be within reach.
    const latReach = maxConnectorKm / KM_PER_DEGREE;
    const lngReach = latReach / Math.max(0.01, Math.cos((point.lat * Math.PI) / 180));
    for (const [i, node] of nodes.entries()) {
      if (Math.abs(node.lat - point.lat) > latReach || Math.abs(node.lng - point.lng) > lngReach) {
        continue;
      }
      const km = haversineKm(point, node);
      if (km < best && km <= maxConnectorKm) {
        nearest = i;
        best = km;
      }
    }
    return nearest;
  }
  function findRoute(from: LatLng, to: LatLng, id: string): Route | null {
    const start = anchor(from),
      goal = anchor(to);
    if (start < 0 || goal < 0) return null;
    if (samePosition(from, to)) {
      return closures([from]).length
        ? null
        : {
            id,
            source: 'graph',
            path: [from],
            distanceKm: 0,
            etaMin: 0,
            safe: true,
            avoidedHazardIds: [],
          };
    }
    if (closures([from, nodes[start]]).length || closures([nodes[goal], to]).length) return null;
    const direct = shortestPath(nodes, neighbors, start, goal, false);
    if (!direct) return null;
    // Report the hazards that disqualified the otherwise shortest road route.
    const avoidedHazardIds = closures(direct);
    const roads = avoidedHazardIds.length
      ? shortestPath(nodes, neighbors, start, goal, true)
      : direct;
    if (!roads) return null;
    const path = [from, ...roads, to].filter((p, i, all) => !i || !samePosition(p, all[i - 1]));
    return {
      id,
      source: 'graph',
      path,
      distanceKm: pathLengthKm(path),
      etaMin: (path.length - 1) * tickMinutes,
      safe: true,
      avoidedHazardIds,
    };
  }
  return (from: LatLng, to: LatLng, id: string) =>
    routeDecision(findRoute(from, to, id), hazards, ts, id);
}

/** Pair the chosen route with a feed event explaining the result. */
export function routeDecision(
  route: Route | null,
  hazards: readonly HazardZone[],
  ts: string,
  id: string,
) {
  const avoided = hazards
    .filter((h) => route?.avoidedHazardIds.includes(h.id))
    .map((h) => `${h.name} (severity ${h.severity})`)
    .join(', ');
  const message = route
    ? `Found a safe delivery route of ${route.distanceKm.toFixed(1)} km${avoided ? ' avoiding ' + avoided : ''}.`
    : 'No safe delivery route is available between these locations.';
  return {
    route,
    events: [
      agentEvent(ts, 'routePlanner', id, route ? 'decision' : 'warning', message, {
        routeId: id,
        avoidedHazardIds: route?.avoidedHazardIds ?? [],
      }),
    ],
  };
}

export type PlanRoute = (
  from: LatLng,
  to: LatLng,
  id: string,
) => ReturnType<typeof routeDecision> | Promise<ReturnType<typeof routeDecision>>;
