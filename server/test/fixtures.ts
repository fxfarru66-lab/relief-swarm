import type {
  HazardZone,
  LatLng,
  ReliefRequest,
  RoadGraph,
  Route,
  SimulationState,
  Supplier,
  Vehicle,
} from '../src/domain/types.js';

export const ts = '2025-11-15T01:00:00.000Z';
export const west = { lat: 13, lng: 80.2 },
  middle = { lat: 13, lng: 80.21 },
  east = { lat: 13, lng: 80.22 };
export const northwest = { lat: 13.01, lng: 80.2 },
  northeast = { lat: 13.01, lng: 80.22 };
export const graph: RoadGraph = {
  nodes: [west, middle, east, northwest, northeast],
  edges: [
    [west, middle],
    [middle, east],
    [west, northwest],
    [northwest, northeast],
    [northeast, east],
  ],
};

export function flood(center: LatLng = middle, severity = 1): HazardZone {
  const delta = 0.001;
  const polygon = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ].map(([y, x]) => ({ lat: center.lat + y * delta, lng: center.lng + x * delta }));
  return {
    id: 'canal',
    name: 'North Canal flood',
    polygon,
    severity,
    updatedAt: ts,
    cause: 'High water',
  };
}
export const vehicle: Vehicle = {
  id: 'truck',
  label: 'Truck',
  position: west,
  status: 'idle',
  capacityKg: 5000,
  loadKg: 0,
};
export const supplier: Supplier = {
  id: 'depot',
  name: 'Depot',
  location: west,
  inventory: { water: 5000, food: 2000, blankets: 0, fuel: 0, medical: 1000 },
};
export const request: ReliefRequest = {
  id: 'clinic',
  location: east,
  items: [{ item: 'medical', qty: 1000 }],
  peopleAffected: 50,
  createdAt: ts,
};
export const route: Route = {
  source: 'graph',
  id: 'road',
  path: [west, middle, east],
  safe: true,
  avoidedHazardIds: [],
  distanceKm: 2.17,
  etaMin: 6,
};
export function dispatchState(overrides: Partial<SimulationState> = {}): SimulationState {
  return {
    ts,
    tick: 0,
    stormLevel: 0,
    roadGraph: graph,
    vehicles: [vehicle],
    requests: [request],
    suppliers: [supplier],
    orders: [],
    routes: [],
    events: [],
    hazards: [],
    ...overrides,
  };
}
