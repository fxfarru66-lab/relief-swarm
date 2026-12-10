import { agentEvent } from '../agents/event.js';
import { maxConnectorKm } from '../agents/routePlanner.js';
import type { AgentEvent, LatLng, SimulationState } from '../domain/types.js';
import { haversineKm } from '../lib/geo.js';

/** Outcome of a GPS fix: the new state and the Fleet Tracker's log line, or why it was refused. */
export type LocationFix =
  | { ok: true; state: SimulationState; event: AgentEvent }
  | { ok: false; status: 404 | 409 | 422; error: string };

/**
 * Apply a GPS fix reported by a truck's telematics unit. Only parked (idle) trucks take fixes:
 * a moving truck's position follows its planned route, so a stray fix cannot desync dispatch.
 * Fixes must land on the road network the route planner can reach.
 */
export function applyLocationFix(
  state: SimulationState,
  roadNodes: readonly LatLng[],
  vehicleId: string,
  position: LatLng,
): LocationFix {
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return { ok: false, status: 404, error: 'Unknown vehicle' };
  if (vehicle.status !== 'idle') {
    return {
      ok: false,
      status: 409,
      error: 'Vehicle is on a route; its position follows the route',
    };
  }
  if (!roadNodes.some((node) => haversineKm(node, position) <= maxConnectorKm)) {
    return { ok: false, status: 422, error: 'Position is outside the road network' };
  }
  const moved = { ...vehicle, position };
  const event = agentEvent(
    state.ts,
    'fleetTracker',
    `${vehicle.id}-gps`,
    'info',
    `Fleet Tracker received a GPS fix: ${vehicle.label} is at ${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}.`,
  );
  return {
    ok: true,
    state: { ...state, vehicles: state.vehicles.map((v) => (v.id === vehicle.id ? moved : v)) },
    event,
  };
}
