import type { AgentEvent, ReliefRequest, SimulationState, Vehicle } from '../domain/types.js';
import { agentEvent } from './event.js';
import { needsAssessor } from './needsAssessor.js';
import { createRoutePlanner, type PlanRoute } from './routePlanner.js';
import { supplyScout, type SupplyOffer } from './supplyScout.js';
import { applyShipment, fitLoad, outstandingRequests, subtractItems } from './dispatch.js';

async function selectShipment(
  request: ReliefRequest,
  offers: SupplyOffer[],
  idle: Vehicle[],
  plan: PlanRoute,
  id: string,
) {
  const candidates = [];
  for (const offer of offers) {
    const delivery = await plan(offer.supplier.location, request.location, id + '/delivery');
    if (!delivery.route) continue;
    for (const vehicle of idle) {
      const load = fitLoad(offer, vehicle.capacityKg - vehicle.loadKg);
      if (!load.items.length) continue;
      const pickup = await plan(vehicle.position, offer.supplier.location, id + '/pickup');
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

/** Assign idle trucks and available stock to priority requests with safe pickup and delivery routes. */
export async function ruleCoordinator(
  state: SimulationState,
  plan: PlanRoute = createRoutePlanner(state.roadGraph, state.hazards, state.ts),
) {
  const { ts } = state;
  const priority = needsAssessor(outstandingRequests(state), ts);
  const events: AgentEvent[] = [...priority.events];
  for (const entry of priority.ranked) {
    let request = entry.request;
    while (request.items.length) {
      const idle = state.vehicles.filter((v) => v.status === 'idle');
      if (!idle.length) return { ...state, events };
      const id = `order-${state.orders.length + 1}`;
      const scout = supplyScout(request, state.suppliers, ts);
      events.push(...scout.events);
      const shipment = await selectShipment(request, scout.offers, idle, plan, id);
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
      const { vehicle, supplier, items, weightKg, pickup } = shipment;
      state = applyShipment(state, request.id, shipment);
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
  return { ...state, events };
}
