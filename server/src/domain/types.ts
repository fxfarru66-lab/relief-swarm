import { z } from 'zod';
import { sanitizeText } from '../security/sanitize.js';

const id = z.string().min(1);
const quantity = z.int().positive();
export const latLngSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type LatLng = z.infer<typeof latLngSchema>;

export const hazardZoneSchema = z.strictObject({
  id,
  name: z.string().min(1),
  polygon: z.array(latLngSchema).min(3),
  severity: z.int().min(1).max(5),
  cause: z.string().min(1),
  updatedAt: z.iso.datetime(),
});
export type HazardZone = z.infer<typeof hazardZoneSchema>;

export const vehicleSchema = z
  .strictObject({
    id,
    label: z.string().min(1),
    position: latLngSchema,
    status: z.enum(['idle', 'enroute', 'delivering', 'returning', 'blocked']),
    capacityKg: z.number().min(2000).max(8000),
    loadKg: z.number().nonnegative(),
    routeId: id.optional(),
    routeIndex: z.int().nonnegative().optional(),
  })
  .refine((v) => v.loadKg <= v.capacityKg, { path: ['loadKg'], message: 'Load exceeds capacity' });
export type Vehicle = z.infer<typeof vehicleSchema>;

export const supplyItemSchema = z.enum(['water', 'food', 'medical', 'blankets', 'fuel']);
export type SupplyItem = z.infer<typeof supplyItemSchema>;
export const supplierSchema = z.strictObject({
  id,
  name: z.string().min(1),
  location: latLngSchema,
  inventory: z.record(supplyItemSchema, z.int().nonnegative()),
});
export type Supplier = z.infer<typeof supplierSchema>;

const itemQuantitySchema = z.strictObject({ item: supplyItemSchema, qty: quantity });
export type ItemQuantity = z.infer<typeof itemQuantitySchema>;
export const requestInputSchema = z.strictObject({
  location: latLngSchema,
  items: z
    .array(itemQuantitySchema)
    .min(1)
    .max(supplyItemSchema.options.length)
    .refine(
      (items) => new Set(items.map(({ item }) => item)).size === items.length,
      'Each supply item must appear once',
    ),
  peopleAffected: quantity,
  note: z.string().trim().max(500).transform(sanitizeText).optional(),
});
export type RequestInput = z.infer<typeof requestInputSchema>;
export const reliefRequestSchema = requestInputSchema.extend({ id, createdAt: z.iso.datetime() });
export type ReliefRequest = z.infer<typeof reliefRequestSchema>;

export const routeSchema = z.strictObject({
  id,
  source: z.enum(['google-routes', 'graph']),
  path: z.array(latLngSchema).min(1),
  distanceKm: z.number().nonnegative(),
  etaMin: z.number().nonnegative(),
  safe: z.boolean(),
  avoidedHazardIds: z.array(id),
});
export type Route = z.infer<typeof routeSchema>;

export const agentEventSchema = z.strictObject({
  id,
  ts: z.iso.datetime(),
  agent: z.enum([
    'weatherSentinel',
    'fleetTracker',
    'supplyScout',
    'routePlanner',
    'needsAssessor',
    'ruleCoordinator',
    'coordinator',
  ]),
  kind: z.enum(['info', 'warning', 'decision', 'action']),
  message: z.string().min(1),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type AgentEvent = z.infer<typeof agentEventSchema>;

export interface RoadGraph {
  nodes: LatLng[];
  edges: [LatLng, LatLng][];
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
  roadGraph: RoadGraph;
  hazards: HazardZone[];
  vehicles: Vehicle[];
  suppliers: Supplier[];
  requests: ReliefRequest[];
  routes: Route[];
  orders: Order[];
  events: AgentEvent[];
}
