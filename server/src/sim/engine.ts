import { isDeepStrictEqual } from 'node:util';
import { agentEvent } from '../agents/event.js';
import { outstandingRequests } from '../agents/dispatch.js';
import { geminiCoordinator } from '../agents/geminiCoordinator.js';
import { weatherSentinel } from '../agents/weatherSentinel.js';
import { readConfig } from '../config.js';
import {
  requestInputSchema,
  type AgentEvent,
  type HazardZone,
  type LatLng,
  type RequestInput,
  type SimulationState,
} from '../domain/types.js';
import { logger } from '../lib/logger.js';
import { createServices } from '../services/index.js';
import { serviceRoutePlanner } from '../services/routes.js';
import { updateJourneys } from './journeys.js';
import { createScenario, readingsAt, simulationTime, withStormLevel } from './scenario.js';

function freezeSnapshot<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freezeSnapshot(child);
  }
  return value;
}

/** Non-weather disasters a responder can report; each closes the roads around one junction. */
const INCIDENTS = [
  { kind: 'Building collapse', severity: 4, cause: 'Building collapse: debris blocks the road' },
  { kind: 'Fire', severity: 4, cause: 'Fire: road closed by fire services' },
  { kind: 'Landslide', severity: 3, cause: 'Landslide across the carriageway' },
  { kind: 'Chemical spill', severity: 5, cause: 'Chemical tanker spill: exclusion zone' },
] as const;
/** An incident stays on the map for an hour of simulated time (20 ticks of 3 minutes). */
const INCIDENT_TICKS = 20;
/** About 450 m: enough to close the junction and the roads leaving it. */
const INCIDENT_RADIUS_DEG = 0.004;

function hexagon(center: LatLng): LatLng[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i;
    return {
      lat: center.lat + INCIDENT_RADIUS_DEG * Math.sin(a),
      lng: center.lng + INCIDENT_RADIUS_DEG * Math.cos(a),
    };
  });
}

const distance2 = (a: LatLng, b: LatLng) => (a.lat - b.lat) ** 2 + (a.lng - b.lng) ** 2;

export interface SimulationChange {
  events: AgentEvent[];
  state: Partial<Omit<SimulationState, 'events'>>;
}

export function createSimulation(seed: number, services = createServices(readConfig({}))) {
  const { weatherTimeline, ...scenario } = createScenario(seed);
  const listeners = new Set<(change: SimulationChange) => void>();
  let sequence = 0;
  let writes = Promise.resolve();
  let commands = Promise.resolve();
  let lastDecisionTick = -1;
  // off: no credentials; standby: configured, no decision yet; live: last decision by Gemini; fallback: last decision rule-based.
  let geminiMode: 'off' | 'standby' | 'live' | 'fallback' = services.gemini.available
    ? 'standby'
    : 'off';
  let lastDemand = '';
  const pendingReroutes = new Set<string>();
  let incidents: { hazard: HazardZone; until: number }[] = [];
  let reported = 0;

  function enqueue<T>(action: () => T | Promise<T>) {
    const result = commands.then(action);
    commands = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  function identify(events: AgentEvent[]) {
    return events.map((event) => ({ ...event, id: `${++sequence}/${event.id}` }));
  }
  function persist(operation: () => Promise<void>) {
    // Preserve stage order even if an earlier Firestore write is slow or fails.
    writes = writes.then(operation).catch(() => {
      logger.error('Simulation store write failed');
    });
  }
  const ts = simulationTime(0);
  const initialWeather = weatherSentinel(readingsAt(weatherTimeline, 0, 0), ts);
  let state: SimulationState = freezeSnapshot({
    ...scenario,
    tick: 0,
    stormLevel: 0,
    ts,
    hazards: initialWeather.hazards,
    events: identify(initialWeather.events),
    orders: [],
    routes: [],
  });
  const initialEvents = state.events;
  persist(() => services.store.append(initialEvents));

  function publish(next: SimulationState, events: AgentEvent[]) {
    const previous = state;
    const added = identify(events);
    state = freezeSnapshot({ ...next, events: [...state.events, ...added].slice(-250) });
    if (added.length) persist(() => services.store.append(added));
    const oldOrders = new Map(previous.orders.map((o) => [o.id, o]));
    for (const order of state.orders) {
      if (oldOrders.get(order.id) !== order) persist(() => services.store.saveOrder(order));
    }
    if (listeners.size) {
      const diff = Object.fromEntries(
        Object.entries(state).filter(
          ([key, value]) =>
            key !== 'events' && !isDeepStrictEqual(previous[key as keyof SimulationState], value),
        ),
      );
      for (const notify of listeners) notify({ events: added, state: diff });
    }
    return state;
  }
  async function update(tick: number, stormLevel: number, move: boolean) {
    const ts = simulationTime(tick);
    const zones = readingsAt(weatherTimeline, tick, 0);
    const weather = weatherSentinel(
      withStormLevel(await services.weather.getRainfall(zones), stormLevel),
      ts,
    );
    incidents = incidents.filter((i) => i.until > tick);
    const hazards = [...weather.hazards, ...incidents.map((i) => i.hazard)];
    const current = { ...state, tick, ts, stormLevel, hazards };
    const plan = serviceRoutePlanner(current, services.routes);
    const journeys = await updateJourneys(current, plan, move);
    if (!move) {
      for (const event of journeys.events) {
        if (event.agent === 'ruleCoordinator' && event.data?.orderId)
          pendingReroutes.add(event.message);
      }
    }
    const ready = { ...current, ...journeys };
    const requests = outstandingRequests(ready);
    const idle = ready.vehicles.filter((v) => v.status === 'idle').map((v) => v.id);
    // GPS positions and waiting-time scores alone do not open a new decision.
    const demand = JSON.stringify([requests.map((r) => [r.id, r.items]), idle]);
    const dispatchable = requests.length && idle.length;
    const roadsReopened =
      current.hazards.length < state.hazards.length ||
      state.hazards.some(
        (h) => (current.hazards.find((next) => next.id === h.id)?.severity ?? 0) < h.severity,
      );
    let next = ready;
    const events = [...weather.events, ...journeys.events];
    if (
      (dispatchable && (demand !== lastDemand || roadsReopened || !move)) ||
      pendingReroutes.size
    ) {
      if (!services.gemini.available || lastDecisionTick !== tick) {
        next = await geminiCoordinator(ready, plan, services.gemini, [...pendingReroutes]);
        if (services.gemini.available)
          geminiMode = next.events.some((e) => e.agent === 'coordinator' && e.kind === 'info')
            ? 'fallback'
            : 'live';
        events.push(...next.events);
        lastDecisionTick = tick;
        lastDemand = demand;
        pendingReroutes.clear();
      }
    }
    return publish(next, events);
  }
  return {
    get state() {
      return state;
    },
    get status() {
      const sources = new Set(state.routes.map((route) => route.source));
      return {
        ...services.status,
        gemini: geminiMode,
        weather: services.weather.mode,
        routes: sources.size > 1 ? 'mixed' : (state.routes[0]?.source ?? services.status.routes),
      };
    },
    subscribe(listener: (change: SimulationChange) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    tick(shouldRun = () => true) {
      return enqueue(() => (shouldRun() ? update(state.tick + 1, state.stormLevel, true) : state));
    },
    escalateStorm() {
      return enqueue(() => update(state.tick, state.stormLevel + 1, false));
    },
    /**
     * Reports a non-weather disaster (collapse, fire, landslide, spill) on the
     * busiest road: the middle of an active route, or a central junction when
     * nothing is moving. The agents then replan around it like any other hazard.
     */
    reportIncident() {
      return enqueue(async () => {
        const n = reported++;
        const type = INCIDENTS[n % INCIDENTS.length];
        const route = state.routes.length ? state.routes[n % state.routes.length] : undefined;
        const nodes = scenario.roadGraph.nodes;
        const center = route
          ? route.path[Math.floor(route.path.length / 2)]
          : nodes[(Math.floor(nodes.length / 2) + 7 * n) % nodes.length];
        const near = [...state.suppliers].sort(
          (a, b) => distance2(a.location, center) - distance2(b.location, center),
        )[0];
        const hazard: HazardZone = {
          id: `incident-${n + 1}`,
          name: `${type.kind} near ${near.name}`,
          polygon: hexagon(center),
          severity: type.severity,
          cause: type.cause,
          updatedAt: state.ts,
        };
        incidents.push({ hazard, until: state.tick + INCIDENT_TICKS });
        publish(state, [
          agentEvent(
            state.ts,
            'weatherSentinel',
            hazard.id,
            'warning',
            `${hazard.name} reported. Severity ${type.severity}/5 hazard: routes will avoid it.`,
          ),
        ]);
        return update(state.tick, state.stormLevel, false);
      });
    },
    addRequest(input: RequestInput) {
      const parsed = requestInputSchema.parse(input);
      return enqueue(() => {
        const request = {
          ...parsed,
          id: `request-${state.requests.length + 1}`,
          createdAt: state.ts,
        };
        const event = agentEvent(
          state.ts,
          'needsAssessor',
          request.id,
          'info',
          `Received ${request.id} for ${request.peopleAffected} people.`,
          { requestId: request.id },
        );
        publish({ ...state, requests: [...state.requests, request] }, [event]);
        return request;
      });
    },
  };
}

export type Simulation = ReturnType<typeof createSimulation>;
