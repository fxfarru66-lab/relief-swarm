/** Client-side mirror of the server's domain types (server/src/domain/types.ts). */

export interface LatLng {
  lat: number;
  lng: number;
}

export type SupplyItem = 'water' | 'food' | 'medical' | 'blankets' | 'fuel';
export const SUPPLY_ITEMS: readonly SupplyItem[] = ['water', 'food', 'medical', 'blankets', 'fuel'];

export interface HazardZone {
  id: string;
  name: string;
  polygon: LatLng[];
  severity: number;
  cause: string;
  updatedAt: string;
}

export type VehicleStatus = 'idle' | 'enroute' | 'delivering' | 'returning' | 'blocked';

export interface Vehicle {
  id: string;
  label: string;
  position: LatLng;
  status: VehicleStatus;
  capacityKg: number;
  loadKg: number;
  routeId?: string;
  routeIndex?: number;
}

export interface Supplier {
  id: string;
  name: string;
  location: LatLng;
  inventory: Partial<Record<SupplyItem, number>>;
}

export interface ItemQuantity {
  item: SupplyItem;
  qty: number;
}

export interface ReliefRequest {
  id: string;
  location: LatLng;
  items: ItemQuantity[];
  peopleAffected: number;
  note?: string;
  createdAt: string;
}

export interface RequestInput {
  location: LatLng;
  items: ItemQuantity[];
  peopleAffected: number;
  note?: string;
}

export interface Route {
  id: string;
  source: 'google-routes' | 'graph';
  path: LatLng[];
  distanceKm: number;
  etaMin: number;
  safe: boolean;
  avoidedHazardIds: string[];
}

export type AgentName =
  | 'weatherSentinel'
  | 'fleetTracker'
  | 'supplyScout'
  | 'routePlanner'
  | 'needsAssessor'
  | 'ruleCoordinator'
  | 'coordinator';

export interface AgentEvent {
  id: string;
  ts: string;
  agent: AgentName;
  kind: 'info' | 'warning' | 'decision' | 'action';
  message: string;
  data?: Record<string, unknown>;
}

export interface Order {
  id: string;
  requestId: string;
  supplierId: string;
  vehicleId: string;
  items: ItemQuantity[];
  weightKg: number;
  stage: 'pickup' | 'delivery' | 'delivered';
}

export interface SimulationState {
  tick: number;
  ts: string;
  stormLevel: number;
  roadGraph: { nodes: LatLng[]; edges: [LatLng, LatLng][] };
  hazards: HazardZone[];
  vehicles: Vehicle[];
  suppliers: Supplier[];
  requests: ReliefRequest[];
  routes: Route[];
  orders: Order[];
  events: AgentEvent[];
}

export interface ServiceStatus {
  gemini: 'off' | 'standby' | 'live' | 'fallback';
  weather: string;
  rainfall?: { source: 'Google Weather' | 'Open-Meteo'; peakMmHr: number };
  routes: string;
  store: string;
}

/** Commander's briefing from `/api/briefing`: Gemini structured output or the rule fallback. */
export interface Briefing {
  headline: string;
  risks: string[];
  actions: string[];
  source: 'gemini' | 'rules';
}

export function isSimulationState(value: unknown): value is SimulationState {
  const v = value as Partial<SimulationState> | null;
  return Boolean(
    v &&
    typeof v.tick === 'number' &&
    Array.isArray(v.hazards) &&
    Array.isArray(v.vehicles) &&
    Array.isArray(v.suppliers) &&
    Array.isArray(v.requests) &&
    Array.isArray(v.events),
  );
}
