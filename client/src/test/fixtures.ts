import type { ServiceStatus, SimulationState } from '../api/types';

const at = (lat: number, lng: number) => ({ lat, lng });

/** A small, deterministic snapshot shaped like the server's `/api/state`. */
export function makeState(overrides: Partial<SimulationState> = {}): SimulationState {
  return {
    tick: 2,
    ts: '2025-11-15T00:36:00Z',
    stormLevel: 1,
    roadGraph: {
      nodes: [at(13, 80.2), at(13, 80.22), at(13.02, 80.2), at(13.02, 80.22)],
      edges: [
        [at(13, 80.2), at(13, 80.22)],
        [at(13, 80.2), at(13.02, 80.2)],
      ],
    },
    hazards: [
      {
        id: 'hazard-1',
        name: 'Adyar riverbank',
        polygon: [at(13, 80.2), at(13.01, 80.2), at(13.01, 80.21)],
        severity: 3,
        cause: 'Heavy rain',
        updatedAt: '2025-11-15T00:36:00Z',
      },
    ],
    vehicles: [
      {
        id: 'vehicle-1',
        label: 'Relief truck 1',
        position: at(13, 80.2),
        status: 'enroute',
        capacityKg: 4000,
        loadKg: 1000,
        routeId: 'route-1',
      },
      {
        id: 'vehicle-2',
        label: 'Relief truck 2',
        position: at(13.02, 80.22),
        status: 'blocked',
        capacityKg: 2000,
        loadKg: 0,
      },
    ],
    suppliers: [
      {
        id: 'supplier-1',
        name: 'Guindy medical depot',
        location: at(13.01, 80.21),
        inventory: { water: 100, food: 50 },
      },
    ],
    requests: [
      {
        id: 'request-1',
        location: at(13.02, 80.2),
        items: [{ item: 'water', qty: 40 }],
        peopleAffected: 120,
        createdAt: '2025-11-15T00:30:00Z',
      },
      {
        id: 'request-2',
        location: at(13, 80.22),
        items: [{ item: 'medical', qty: 5 }],
        peopleAffected: 30,
        createdAt: '2025-11-15T00:30:00Z',
      },
    ],
    routes: [
      {
        id: 'route-1',
        source: 'graph',
        path: [at(13, 80.2), at(13.02, 80.2)],
        distanceKm: 3.2,
        etaMin: 9,
        safe: true,
        avoidedHazardIds: ['hazard-1'],
      },
    ],
    orders: [
      {
        id: 'order-1',
        requestId: 'request-1',
        supplierId: 'supplier-1',
        vehicleId: 'vehicle-1',
        items: [{ item: 'water', qty: 40 }],
        weightKg: 40,
        stage: 'delivered',
      },
    ],
    events: [
      {
        id: 'e1',
        ts: '2025-11-15T00:33:00Z',
        agent: 'weatherSentinel',
        kind: 'warning',
        message: 'Rainfall rising over Adyar.',
      },
      {
        id: 'e2',
        ts: '2025-11-15T00:36:00Z',
        agent: 'ruleCoordinator',
        kind: 'decision',
        message: 'Dispatched Relief truck 1 for request-1.',
      },
    ],
    ...overrides,
  };
}

export const STATUS: ServiceStatus = {
  gemini: 'off',
  weather: 'sim',
  routes: 'graph',
  store: 'memory',
};

/** Minimal EventSource stand-in that lets a test push named server-sent events. */
export class FakeEventSource {
  static instances: FakeEventSource[] = [];
  static readonly CLOSED = 2;
  readyState = 1;
  onerror: (() => void) | null = null;
  private listeners = new Map<string, ((e: MessageEvent) => void)[]>();
  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  emit(type: string, data: unknown) {
    const event = new MessageEvent(type, { data: JSON.stringify(data) });
    this.listeners.get(type)?.forEach((fn) => fn(event));
  }
  close() {
    this.readyState = 2;
  }
}

/** Two live disasters, shaped like `/api/disasters`. */
export const DISASTERS = {
  source: 'gdacs',
  updatedAt: '2026-12-10T05:00:00Z',
  events: [
    {
      id: 'TC-1',
      type: 'TC',
      kind: 'Tropical cyclone',
      name: 'KAANI-26',
      alert: 'Orange',
      lat: 1.4,
      lng: 78.9,
      from: '2026-12-08T00:00:00',
      to: '2026-12-09T00:00:00',
      report: 'https://www.gdacs.org/report.aspx?eventid=1',
    },
    {
      id: 'EQ-2',
      type: 'EQ',
      kind: 'Earthquake',
      name: 'Earthquake in Papua New Guinea',
      alert: 'Green',
      lat: -9.9,
      lng: 154.2,
      from: '2026-12-06T00:00:00',
      to: '2026-12-06T00:00:00',
    },
  ],
};
