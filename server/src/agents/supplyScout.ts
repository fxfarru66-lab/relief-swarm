import type { ItemQuantity, ReliefRequest, Supplier } from '../domain/types.js';
import { haversineKm } from '../lib/geo.js';
import { agentEvent } from './event.js';

export interface SupplyOffer {
  supplier: Supplier;
  distanceKm: number;
  items: ItemQuantity[];
  complete: boolean;
}

/** Find suppliers with requested items in stock and rank their offers by distance. */
export function supplyScout(request: ReliefRequest, suppliers: readonly Supplier[], ts: string) {
  const offers: SupplyOffer[] = [];
  for (const supplier of suppliers) {
    const items = request.items
      .map(({ item, qty }) => ({ item, qty: Math.min(qty, supplier.inventory[item]) }))
      .filter(({ qty }) => qty > 0);
    if (items.length)
      offers.push({
        supplier,
        items,
        distanceKm: haversineKm(supplier.location, request.location),
        complete: request.items.every(({ item, qty }) => supplier.inventory[item] >= qty),
      });
  }
  offers.sort((a, b) => a.distanceKm - b.distanceKm);
  return {
    offers,
    events: [
      agentEvent(
        ts,
        'supplyScout',
        request.id,
        'info',
        `Supply Scout identified available supplies for ${request.id} at ${offers.length} warehouses.`,
      ),
    ],
  };
}
