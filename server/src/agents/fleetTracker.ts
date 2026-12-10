import type { HazardZone, Route, Vehicle } from '../domain/types.js';
import { pathIntersectsAnyHazard, roadClearanceKmPerLevel, samePosition } from '../lib/geo.js';
import { agentEvent } from './event.js';

// A Google road polyline can pass the same junction twice.
/** Find the vehicle’s current waypoint, preferring its recorded index at repeated junctions. */
export function vehicleRouteIndex(vehicle: Vehicle, route: Route) {
  const index = vehicle.routeIndex;
  if (index !== undefined && route.path[index] && samePosition(route.path[index], vehicle.position))
    return index;
  return route.path.findIndex((p) => samePosition(p, vehicle.position));
}

// The simulator advances one road segment per tick. The caller handles pickup and delivery on arrival.
/** Advance a vehicle one safe segment or mark it blocked, and report its progress. */
export function fleetTracker(
  vehicle: Vehicle,
  route: Route,
  hazards: readonly HazardZone[],
  ts: string,
) {
  const index = vehicleRouteIndex(vehicle, route);
  const next = route.path[index + 1] ?? vehicle.position;
  const hazardIds = pathIntersectsAnyHazard(
    [vehicle.position, next],
    hazards,
    roadClearanceKmPerLevel,
  );
  const blocked = vehicle.routeId !== route.id || index < 0 || !route.safe || hazardIds.length > 0;
  const tracked: Vehicle = blocked
    ? { ...vehicle, status: 'blocked' }
    : { ...vehicle, position: next, routeIndex: Math.min(index + 1, route.path.length - 1) };
  const arrived = !blocked && index + 1 >= route.path.length - 1;
  const message = `Fleet Tracker is tracking vehicle locations. ${vehicle.label} ${blocked ? 'is blocked' : arrived ? 'reached its stop' : 'advanced one segment'}.`;
  return {
    vehicle: tracked,
    arrived,
    events: [
      agentEvent(ts, 'fleetTracker', vehicle.id, blocked ? 'warning' : 'info', message, {
        vehicleId: vehicle.id,
        hazardIds,
      }),
    ],
  };
}
