import type { HazardZone, LatLng, SimulationState } from '../domain/types.js';

/** Non-weather disasters a responder can report; each closes the roads around one junction. */
const INCIDENTS = [
  { kind: 'Building collapse', severity: 4, cause: 'Building collapse: debris blocks the road' },
  { kind: 'Fire', severity: 4, cause: 'Fire: road closed by fire services' },
  { kind: 'Landslide', severity: 3, cause: 'Landslide across the carriageway' },
  { kind: 'Chemical spill', severity: 5, cause: 'Chemical tanker spill: exclusion zone' },
] as const;
/** An incident stays on the map for an hour of simulated time (20 ticks of 3 minutes). */
const INCIDENT_TICKS = 20;
/** About 450 m: enough to close the junction and the roads leaving it. */
const INCIDENT_RADIUS_DEG = 0.004;

function hexagon(center: LatLng): LatLng[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i;
    return {
      lat: center.lat + INCIDENT_RADIUS_DEG * Math.sin(a),
      lng: center.lng + INCIDENT_RADIUS_DEG * Math.cos(a),
    };
  });
}

const distance2 = (a: LatLng, b: LatLng) => (a.lat - b.lat) ** 2 + (a.lng - b.lng) ** 2;

export interface Incident {
  hazard: HazardZone;
  until: number;
}

/** Place the next reported incident on an active route or a central road junction. */
export function createIncident(n: number, state: SimulationState, nodes: LatLng[]): Incident {
  const type = INCIDENTS[n % INCIDENTS.length];
  const route = state.routes.length ? state.routes[n % state.routes.length] : undefined;
  const center = route
    ? route.path[Math.floor(route.path.length / 2)]
    : nodes[(Math.floor(nodes.length / 2) + 7 * n) % nodes.length];
  const near = [...state.suppliers].sort(
    (a, b) => distance2(a.location, center) - distance2(b.location, center),
  )[0];
  const hazard: HazardZone = {
    id: `incident-${n + 1}`,
    name: `${type.kind} near ${near.name}`,
    polygon: hexagon(center),
    severity: type.severity,
    cause: type.cause,
    updatedAt: state.ts,
  };
  return { hazard, until: state.tick + INCIDENT_TICKS };
}
