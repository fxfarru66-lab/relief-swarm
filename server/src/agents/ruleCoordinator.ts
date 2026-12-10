import type {
  AgentEvent,
  ItemQuantity,
  Order,
  ReliefRequest,
  SimulationState,
  Supplier,
  SupplyItem,
  Vehicle,
} from '../domain/types.js';
import { agentEvent } from './event.js';
import { needsAssessor } from './needsAssessor.js';
import { createRoutePlanner, type PlanRoute } from './routePlanner.js';
import { supplyScout, type SupplyOffer } from './supplyScout.js';

// Kilograms per dispatch unit (litre, food pack, medical kit, blanket or fuel can).
const unitKg: Record<SupplyItem, number> = { water: 1, food: 2, medical: 3, blankets: 2, fuel: 5 };

function subtractItems(items: ItemQuantity[], allocated: ItemQuantity[]) {
  return items
    .map(({ item, qty }) => ({
      item,
      qty: qty - (allocated.find((line) => line.item === item)?.qty ?? 0),
    }))
    .filter((line) => line.qty > 0);
}

function fitLoad(offer: SupplyOffer, availableKg: number) {
  let weightKg = 0;
  const items: ItemQuantity[] = [];
  for (const { item, qty } of offer.items) {
    const count = Math.min(qty, Math.floor((availableKg - weightKg) / unitKg[item]));
    if (count > 0) {
      items.push({ item, qty: count });
      weightKg += count * unitKg[item];
    }
  }
  return { items, weightKg };
}

function selectShipment(
  request: ReliefRequest,
  offers: SupplyOffer[],
  idle: Vehicle[],
  plan: PlanRoute,
  id: string,
) {
  const candidates = [];
  for (const offer of offers) {
    const delivery = plan(offer.supplier.location, request.location, id + '/delivery');
    if (!delivery.route) continue;
    for (const vehicle of idle) {
      const load = fitLoad(offer, vehicle.capacityKg - vehicle.loadKg);
      if (!load.items.length) continue;
      const pickup = plan(vehicle.position, offer.supplier.location, id + '/pickup');
      if (!pickup.route) continue;
      candidates.push({
        vehicle,
        supplier: offer.supplier,
        ...load,
        units: load.items.reduce((sum, line) => sum + line.qty, 0),
        pickup: pickup.route,
        delivery: delivery.route,
        events: [...pickup.events, ...delivery.events],
      });
    }
  }
  // Prefer filling the most units, then the closest reachable warehouse to the request.
  // For the same offer, send the capable idle truck with the shortest safe pickup route.
  candidates.sort(
    (a, b) =>
      b.units - a.units ||
      a.delivery.distanceKm - b.delivery.distanceKm ||
      a.pickup.distanceKm - b.pickup.distanceKm,
  );
  return candidates[0];
}

function reserve(suppliers: Supplier[], supplier: Supplier, items: ItemQuantity[]) {
  const inventory = { ...supplier.inventory };
  for (const { item, qty } of items) inventory[item] -= qty;
  return suppliers.map((s) => (s.id === supplier.id ? { ...s, inventory } : s));
}

export function ruleCoordinator(
  state: SimulationState,
  plan = createRoutePlanner(state.roadGraph, state.hazards, state.ts),
) {
  const { ts } = state;
  let vehicles = [...state.vehicles],
    suppliers = [...state.suppliers];
  const orders = [...state.orders],
    routes = [...state.routes];
  const outstanding = new Map(state.requests.map((request) => [request.id, request.items]));
  for (const order of orders) {
    const items = outstanding.get(order.requestId)!;
    outstanding.set(order.requestId, subtractItems(items, order.items));
  }
  const requests = state.requests
    .map((request) => ({ ...request, items: outstanding.get(request.id)! }))
    .filter((request) => request.items.length);
  const priority = needsAssessor(requests, ts);
  const events: AgentEvent[] = [...priority.events];
  for (const entry of priority.ranked) {
    let request = entry.request;
    while (request.items.length) {
      const idle = vehicles.filter((v) => v.status === 'idle');
      if (!idle.length) return { vehicles, suppliers, orders, routes, events };
      const id = `order-${orders.length + 1}`;
      const scout = supplyScout(request, suppliers, ts);
      events.push(...scout.events);
      const shipment = selectShipment(request, scout.offers, idle, plan, id);
      if (!shipment) {
        events.push(
          agentEvent(
            ts,
            'ruleCoordinator',
            request.id,
            'warning',
            `Deferred ${request.id}: no shipment has available stock, truck capacity and a safe delivery route.`,
          ),
        );
        break;
      }
      const { vehicle, supplier, items, weightKg, pickup, delivery } = shipment;
      const loaded = pickup.distanceKm === 0;
      const stage: Order['stage'] = loaded ? 'delivery' : 'pickup';
      const route = loaded ? delivery : pickup;
      orders.push({
        id,
        requestId: request.id,
        vehicleId: vehicle.id,
        supplierId: supplier.id,
        stage,
        items,
        weightKg,
      });
      routes.push(route);
      suppliers = reserve(suppliers, supplier, items);
      vehicles = vehicles.map((v) =>
        v.id === vehicle.id
          ? {
              ...v,
              status: loaded ? 'delivering' : 'enroute',
              loadKg: v.loadKg + (loaded ? weightKg : 0),
              routeId: route.id,
            }
          : v,
      );
      events.push(
        ...shipment.events,
        agentEvent(
          ts,
          'ruleCoordinator',
          id,
          'decision',
          `Dispatched ${vehicle.label} for ${request.id} (priority ${entry.score}). ${supplier.name} reserved ${weightKg} kg. This truck has the shortest eligible pickup route (${pickup.distanceKm.toFixed(1)} km) for that shipment.`,
          {
            orderId: id,
            requestId: request.id,
            supplierId: supplier.id,
            vehicleId: vehicle.id,
            score: entry.score,
          },
        ),
      );
      request = { ...request, items: subtractItems(request.items, items) };
    }
  }
  return { vehicles, suppliers, orders, routes, events };
}
