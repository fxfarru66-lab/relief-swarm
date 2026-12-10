import type { LatLng, ServiceStatus, SimulationState, VehicleStatus } from '../../api/types';

export type RequestState = 'waiting' | 'assigned' | 'delivered';

export function requestState(state: SimulationState, requestId: string): RequestState {
  const orders = state.orders.filter((o) => o.requestId === requestId);
  if (orders.some((o) => o.stage === 'delivered')) return 'delivered';
  return orders.length ? 'assigned' : 'waiting';
}

export interface Kpis {
  peopleReached: number;
  peopleWaiting: number;
  delivered: number;
  orders: number;
  trucksMoving: number;
  trucks: number;
  hazards: number;
  maxSeverity: number;
  saferRoutes: number;
  stormLevel: number;
}

export function kpis(state: SimulationState): Kpis {
  let peopleReached = 0;
  let peopleWaiting = 0;
  for (const r of state.requests) {
    if (requestState(state, r.id) === 'delivered') peopleReached += r.peopleAffected;
    else peopleWaiting += r.peopleAffected;
  }
  return {
    peopleReached,
    peopleWaiting,
    delivered: state.orders.filter((o) => o.stage === 'delivered').length,
    orders: state.orders.length,
    trucksMoving: state.vehicles.filter((v) => v.status !== 'idle').length,
    trucks: state.vehicles.length,
    hazards: state.hazards.length,
    maxSeverity: state.hazards.reduce((m, h) => Math.max(m, h.severity), 0),
    saferRoutes: state.routes.filter((r) => r.avoidedHazardIds.length > 0).length,
    stormLevel: state.stormLevel,
  };
}

export const VEHICLE_STATUS: Record<VehicleStatus, { text: string; tone: string }> = {
  idle: { text: 'Idle', tone: 'idle' },
  enroute: { text: 'En route', tone: 'busy' },
  delivering: { text: 'Delivering', tone: 'good' },
  returning: { text: 'Returning', tone: 'idle' },
  blocked: { text: 'Blocked by flood', tone: 'warn' },
};

export const REQUEST_STATUS: Record<RequestState, { text: string; tone: string }> = {
  waiting: { text: 'Waiting', tone: 'warn' },
  assigned: { text: 'Truck assigned', tone: 'busy' },
  delivered: { text: 'Delivered', tone: 'good' },
};

/** Plain-language labels for the live integration status. */
export function serviceChips(status: ServiceStatus | null) {
  const gemini = {
    off: 'off · rule engine',
    standby: 'ready',
    live: 'live',
    fallback: 'rule fallback',
  } as const;
  return [
    { name: 'Gemini', value: status ? gemini[status.gemini] : '…', icon: 'spark' },
    {
      name: 'Weather',
      value: status ? (status.weather === 'live' ? 'Weather API live' : 'simulated') : '…',
      icon: 'rain',
    },
    {
      name: 'Routes',
      value: status
        ? status.routes === 'google-routes'
          ? 'Routes API live'
          : status.routes === 'mixed'
            ? 'Routes API + A*'
            : 'road-graph A*'
        : '…',
      icon: 'route',
    },
    {
      name: 'Event log',
      value: status ? (status.store === 'firestore' ? 'Firestore' : 'in-memory') : '…',
      icon: 'db',
    },
  ] as const;
}

/** Equirectangular projection of the scenario's area onto an SVG of width `width`. */
export function projector(points: readonly LatLng[], width = 600, pad = 0.006) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats) - pad;
  const maxLat = Math.max(...lats) + pad;
  const minLng = Math.min(...lngs) - pad;
  const maxLng = Math.max(...lngs) + pad;
  const height = Math.round((width * (maxLat - minLat)) / (maxLng - minLng));
  return {
    width,
    height,
    x: (lng: number) => ((lng - minLng) / (maxLng - minLng)) * width,
    y: (lat: number) => ((maxLat - lat) / (maxLat - minLat)) * height,
  };
}

const IST = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

export function clock(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : IST.format(d);
}

/** A plain-language situation report, the way a duty officer would read it out. */
export function sitrep(state: SimulationState): string[] {
  const k = kpis(state);
  const worst = [...state.hazards].sort((a, b) => b.severity - a.severity)[0];
  const blocked = state.vehicles.filter((v) => v.status === 'blocked').length;
  const delivered = state.requests.filter((r) => requestState(state, r.id) === 'delivered').length;
  const wettest = [...state.suppliers].sort(
    (a, b) => (b.inventory.water ?? 0) - (a.inventory.water ?? 0),
  )[0];
  return [
    worst
      ? `${worst.name}: flood severity ${worst.severity}/5 — ${worst.cause.toLowerCase()}.`
      : 'No flood zones reported yet.',
    blocked
      ? `${blocked} of ${k.trucks} relief trucks are blocked by water.`
      : `All ${k.trucks} relief trucks have a dry road.`,
    `${k.saferRoutes} delivery route${k.saferRoutes === 1 ? '' : 's'} planned around flooded roads.`,
    `${delivered} of ${state.requests.length} relief requests delivered; ${k.peopleWaiting.toLocaleString('en-IN')} people still waiting.`,
    ...(wettest
      ? [
          `${wettest.name} holds the most drinking water (${(wettest.inventory.water ?? 0).toLocaleString('en-IN')} units).`,
        ]
      : []),
  ];
}
