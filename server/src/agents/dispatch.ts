import type {
  ItemQuantity,
  Order,
  Route,
  SimulationState,
  SupplyItem,
  Vehicle,
  Supplier,
} from '../domain/types.js';
import type { SupplyOffer } from './supplyScout.js';

// Kilograms per dispatch unit (litre, food pack, medical kit, blanket or fuel can).
const unitKg: Record<SupplyItem, number> = { water: 1, food: 2, medical: 3, blankets: 2, fuel: 5 };

/** Return the item quantities still needed after subtracting an allocation. */
export function subtractItems(items: ItemQuantity[], allocated: ItemQuantity[]) {
  return items
    .map(({ item, qty }) => ({
      item,
      qty: qty - (allocated.find((line) => line.item === item)?.qty ?? 0),
    }))
    .filter((line) => line.qty > 0);
}

/** Select the offered items that fit within the remaining weight allowance. */
export function fitLoad(offer: SupplyOffer, availableKg: number) {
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

/** Return requests with quantities still uncovered by existing orders. */
export function outstandingRequests(state: SimulationState) {
  const outstanding = new Map(state.requests.map((request) => [request.id, request.items]));
  for (const order of state.orders) {
    outstanding.set(
      order.requestId,
      subtractItems(outstanding.get(order.requestId) ?? [], order.items),
    );
  }
  return state.requests
    .map((request) => ({ ...request, items: outstanding.get(request.id) ?? [] }))
    .filter((request) => request.items.length);
}

export interface Shipment {
  vehicle: Vehicle;
  supplier: Supplier;
  items: ItemQuantity[];
  weightKg: number;
  pickup: Route;
  delivery: Route;
}

/** Reserve stock, record the order and assign the truck to its first route. */
export function applyShipment(
  state: SimulationState,
  requestId: string,
  shipment: Shipment,
): SimulationState {
  const { vehicle, supplier, items, weightKg, pickup, delivery } = shipment;
  const loaded = pickup.distanceKm === 0;
  const route = loaded ? delivery : pickup;
  const order: Order = {
    id: `order-${state.orders.length + 1}`,
    requestId,
    vehicleId: vehicle.id,
    supplierId: supplier.id,
    stage: loaded ? 'delivery' : 'pickup',
    items,
    weightKg,
  };
  const inventory = { ...supplier.inventory };
  for (const { item, qty } of items) inventory[item] -= qty;
  return {
    ...state,
    orders: [...state.orders, order],
    routes: [...state.routes, route],
    suppliers: state.suppliers.map((s) => (s.id === supplier.id ? { ...s, inventory } : s)),
    vehicles: state.vehicles.map((v) =>
      v.id === vehicle.id
        ? {
            ...v,
            status: loaded ? 'delivering' : 'enroute',
            loadKg: v.loadKg + (loaded ? weightKg : 0),
            routeId: route.id,
            routeIndex: 0,
          }
        : v,
    ),
  };
}
