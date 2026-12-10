import type { FunctionCall } from '@google/genai';
import type { LatLng, Route, SimulationState } from '../domain/types.js';
import { pathIntersectsAnyHazard, roadClearanceKmPerLevel, samePosition } from '../lib/geo.js';
import { applyShipment, fitLoad, outstandingRequests } from './dispatch.js';
import { agentEvent } from './event.js';
import { needsAssessor } from './needsAssessor.js';
import { plainText } from './prompts.js';
import type { PlanRoute } from './routePlanner.js';
import { supplyScout } from './supplyScout.js';

// Route handles and proposed changes belong to this decision only.
/** Create the tools that look up supplies, plan routes and validate dispatches for one decision. */
export function decisionTools(initial: SimulationState, plan: PlanRoute) {
  let state = { ...initial, events: [] as SimulationState['events'] };
  const routes = new Map<string, { supplierId: string; requestId: string; route: Route }>();
  function reject(reason: string) {
    state.events.push(
      agentEvent(state.ts, 'coordinator', 'reject', 'decision', 'Rejected dispatch. ' + reason),
    );
    return { error: reason };
  }
  function safeLeg(route: Route | null, from: LatLng, to: LatLng): route is Route {
    return (
      !!route?.safe &&
      route.path.length > 0 &&
      samePosition(route.path[0], from) &&
      samePosition(route.path[route.path.length - 1], to) &&
      !pathIntersectsAnyHazard(route.path, state.hazards, roadClearanceKmPerLevel).length
    );
  }
  return {
    get state() {
      return state;
    },
    async execute(call: FunctionCall, explanation: string, signal: AbortSignal) {
      const args = call.args ?? {};
      const requests = outstandingRequests(state);
      const request = requests.find(
        (r) => r.id === (call.name === 'plan_safe_route' ? args.to : args.requestId),
      );
      const supplier = state.suppliers.find(
        (s) => s.id === (call.name === 'plan_safe_route' ? args.from : args.supplierId),
      );
      switch (call.name) {
        case 'get_priorities': {
          const { ranked, events } = needsAssessor(requests, state.ts);
          state.events.push(...events);
          return {
            output: ranked.map(({ request: { id, location, items, peopleAffected }, score }) => ({
              id,
              location,
              items,
              peopleAffected,
              score,
            })),
          };
        }
        case 'list_available_vehicles':
          return {
            output: state.vehicles
              .filter((v) => v.status === 'idle')
              .map((v) => ({
                id: v.id,
                position: v.position,
                availableKg: v.capacityKg - v.loadKg,
              })),
          };
        case 'find_supplies': {
          if (!request) return { error: 'Unknown or fulfilled request' };
          const { offers, events } = supplyScout(request, state.suppliers, state.ts);
          state.events.push(...events);
          return {
            output: offers.map((o) => ({
              supplierId: o.supplier.id,
              name: o.supplier.name,
              location: o.supplier.location,
              distanceKm: o.distanceKm,
              ...fitLoad(o, Infinity),
            })),
          };
        }
        case 'plan_safe_route': {
          if (!supplier || !request)
            return { error: 'Expected supplier and outstanding request IDs' };
          const id = `plan-${routes.size + 1}`;
          const { route, events } = await plan(supplier.location, request.location, id);
          signal.throwIfAborted();
          state.events.push(...events);
          if (!route) return { error: 'No safe delivery route' };
          routes.set(id, { supplierId: supplier.id, requestId: request.id, route });
          return { output: { routeId: id, distanceKm: route.distanceKm, etaMin: route.etaMin } };
        }
        case 'dispatch': {
          const vehicle = state.vehicles.find(
            (v) => v.id === args.vehicleId && v.status === 'idle',
          );
          const delivery = typeof args.routeId === 'string' && routes.get(args.routeId);
          if (!request || !supplier || !vehicle)
            return reject('Request, supplier or idle truck is unavailable.');
          if (
            !delivery ||
            delivery.requestId !== request.id ||
            delivery.supplierId !== supplier.id ||
            !safeLeg(delivery.route, supplier.location, request.location)
          )
            return reject('Delivery route does not match a safe planned route.');
          const offer = supplyScout(request, [supplier], state.ts).offers[0];
          if (!offer) return reject('No outstanding items are in stock.');
          const load = fitLoad(offer, Infinity);
          if (load.weightKg > vehicle.capacityKg - vehicle.loadKg)
            return reject('The shipment exceeds available truck capacity.');
          const rationale = plainText(
            typeof args.rationale === 'string' ? args.rationale : explanation,
          );
          if (!rationale) return reject('A dispatch rationale is required.');
          const id = `order-${state.orders.length + 1}`;
          const pickup = await plan(vehicle.position, supplier.location, id + '/pickup');
          signal.throwIfAborted();
          if (!safeLeg(pickup.route, vehicle.position, supplier.location))
            return reject('No safe pickup route is available.');
          state = applyShipment(state, request.id, {
            vehicle,
            supplier,
            ...load,
            pickup: pickup.route,
            delivery: { ...delivery.route, id: id + '/delivery' },
          });
          state.events.push(
            ...pickup.events,
            agentEvent(
              state.ts,
              'coordinator',
              id,
              'decision',
              `Dispatched ${vehicle.label} for ${request.id}. ${rationale}`,
              {
                orderId: id,
                requestId: request.id,
                supplierId: supplier.id,
                vehicleId: vehicle.id,
              },
            ),
          );
          return { output: { orderId: id, weightKg: load.weightKg } };
        }
        default:
          return { error: 'Unknown tool' };
      }
    },
  };
}
