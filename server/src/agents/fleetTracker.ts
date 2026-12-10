import type { HazardZone, Route, Vehicle } from '../domain/types.js';
import { pathIntersectsAnyHazard, roadClearanceKmPerLevel, samePosition } from '../lib/geo.js';
import { agentEvent } from './event.js';

// The simulator advances one road segment per tick. The caller handles pickup and delivery on arrival.
export function fleetTracker(
  vehicle: Vehicle,
  route: Route,
  hazards: readonly HazardZone[],
  ts: string,
) {
  const index = route.path.findIndex((p) => samePosition(p, vehicle.position));
  const next = route.path[index + 1] ?? vehicle.position;
  const hazardIds = pathIntersectsAnyHazard(
    [vehicle.position, next],
    hazards,
    roadClearanceKmPerLevel,
  );
  const blocked = vehicle.routeId !== route.id || index < 0 || !route.safe || hazardIds.length > 0;
  const tracked: Vehicle = blocked
    ? { ...vehicle, status: 'blocked' }
    : { ...vehicle, position: next };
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
