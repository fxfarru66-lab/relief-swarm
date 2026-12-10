import { agentEvent } from '../agents/event.js';
import { fleetTracker, vehicleRouteIndex } from '../agents/fleetTracker.js';
import type { PlanRoute } from '../agents/routePlanner.js';
import type { AgentEvent, LatLng, Route, SimulationState, Vehicle } from '../domain/types.js';
import { pathIntersectsAnyHazard, roadClearanceKmPerLevel } from '../lib/geo.js';

// A storm can close a later segment while the truck is still approaching it.
export async function updateJourneys(state: SimulationState, plan: PlanRoute, move: boolean) {
  const events: AgentEvent[] = [];
  const vehicles = new Map(state.vehicles.map((v) => [v.id, v]));
  const previousRoutes = new Map(state.routes.map((r) => [r.id, r]));
  const routes: Route[] = [];
  const orders = await Promise.all(
    state.orders.map(async (original) => {
      if (original.stage === 'delivered') return original;
      let order = original;
      const assigned = vehicles.get(order.vehicleId);
      const request = state.requests.find((r) => r.id === order.requestId);
      // Orders always reference a known truck and request; skip defensively if not.
      if (!assigned || !request) return original;
      let vehicle: Vehicle = assigned;
      let route = vehicle.routeId ? previousRoutes.get(vehicle.routeId) : undefined;

      async function setCourse(destination: LatLng, rerouting: boolean) {
        const result = await plan(
          vehicle.position,
          destination,
          `${order.id}/${order.stage}/${state.tick}/${state.stormLevel}`,
        );
        events.push(...result.events);
        route = result.route ?? undefined;
        vehicle = {
          ...vehicle,
          routeId: route?.id,
          routeIndex: route ? 0 : undefined,
          status: route ? (order.stage === 'pickup' ? 'enroute' : 'delivering') : 'blocked',
        };
        if (rerouting) {
          const message = route
            ? `Rerouted ${vehicle.label} around road closures for ${order.id}.`
            : `${vehicle.label} is blocked. Holding ${order.id} until a safe road opens.`;
          events.push(
            agentEvent(
              state.ts,
              'ruleCoordinator',
              order.id,
              route ? 'decision' : 'warning',
              message,
              { orderId: order.id, vehicleId: vehicle.id, routeId: route?.id },
            ),
          );
        }
      }

      const index = route ? vehicleRouteIndex(vehicle, route) : -1;
      if (
        !route ||
        index < 0 ||
        pathIntersectsAnyHazard(route.path.slice(index), state.hazards, roadClearanceKmPerLevel)
          .length
      ) {
        const destination =
          order.stage === 'delivery'
            ? request.location
            : (state.suppliers.find((s) => s.id === order.supplierId)?.location ??
              request.location);
        await setCourse(destination, true);
      }
      if (move && route) {
        const tracked = fleetTracker(vehicle, route, state.hazards, state.ts);
        events.push(...tracked.events);
        vehicle = tracked.vehicle;
        if (tracked.arrived && order.stage === 'pickup') {
          order = { ...order, stage: 'delivery' };
          vehicle = { ...vehicle, loadKg: vehicle.loadKg + order.weightKg };
          await setCourse(request.location, false);
        } else if (tracked.arrived) {
          order = { ...order, stage: 'delivered' };
          vehicle = {
            ...vehicle,
            loadKg: vehicle.loadKg - order.weightKg,
            status: 'idle',
            routeId: undefined,
            routeIndex: undefined,
          };
          route = undefined;
          events.push(
            agentEvent(
              state.ts,
              'ruleCoordinator',
              order.id,
              'action',
              `${vehicle.label} delivered ${order.weightKg} kg for ${request.id}.`,
              { orderId: order.id },
            ),
          );
        }
      }
      vehicles.set(vehicle.id, vehicle);
      if (route) routes.push(route);
      return order;
    }),
  );
  return { orders, routes, vehicles: [...vehicles.values()], events };
}
