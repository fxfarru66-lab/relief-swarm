import { isDeepStrictEqual } from 'node:util';
import { agentEvent } from '../agents/event.js';
import { outstandingRequests } from '../agents/dispatch.js';
import { geminiCoordinator } from '../agents/geminiCoordinator.js';
import { weatherSentinel } from '../agents/weatherSentinel.js';
import { readConfig } from '../config.js';
import {
  latLngSchema,
  requestInputSchema,
  type AgentEvent,
  type LatLng,
  type RequestInput,
  type SimulationState,
} from '../domain/types.js';
import { logger } from '../lib/logger.js';
import { createServices } from '../services/index.js';
import { serviceRoutePlanner } from '../services/routes.js';
import { createIncident, type Incident } from './incidents.js';
import { updateJourneys } from './journeys.js';
import { createScenario, readingsAt, simulationTime, withStormLevel } from './scenario.js';
import { applyLocationFix } from './telemetry.js';

function freezeSnapshot<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freezeSnapshot(child);
  }
  return value;
}

export interface SimulationChange {
  events: AgentEvent[];
  state: Partial<Omit<SimulationState, 'events'>>;
}

const ignore = () => undefined;

/** Create a simulation that queues commands and publishes each state change to its subscribers. */
export function createSimulation(
  seed: number,
  services = createServices(readConfig({ NODE_ENV: process.env.NODE_ENV })),
) {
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
  let incidents: Incident[] = [];
  let reported = 0;

  function enqueue<T>(action: () => T | Promise<T>) {
    const result = commands.then(action);
    // The queue only orders commands; each caller handles its own result or error.
    commands = result.then(ignore, ignore);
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
            key !== 'events' &&
            // State is immutable, so an unchanged slice is the same object: skip the deep compare.
            previous[key as keyof SimulationState] !== value &&
            !isDeepStrictEqual(previous[key as keyof SimulationState], value),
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
    // A calm city still needs drills: after a quiet spell, report a fresh incident so the
    // swarm always has live work to route around.
    if (!weather.hazards.length && !incidents.length && tick % 6 === 0) {
      incidents.push(createIncident(reported++, state, scenario.roadGraph.nodes));
    }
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
        rainfall: services.weather.rainfall,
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
        const incident = createIncident(reported++, state, scenario.roadGraph.nodes);
        incidents.push(incident);
        const { hazard } = incident;
        publish(state, [
          agentEvent(
            state.ts,
            'weatherSentinel',
            hazard.id,
            'warning',
            `${hazard.name} reported. Severity ${hazard.severity}/5 hazard: routes will avoid it.`,
          ),
        ]);
        return update(state.tick, state.stormLevel, false);
      });
    },
    /** A GPS fix from a truck's telematics unit; see `applyLocationFix` for the rules. */
    reportLocation(vehicleId: string, position: LatLng) {
      const parsed = latLngSchema.parse(position);
      return enqueue(() => {
        const fix = applyLocationFix(state, scenario.roadGraph.nodes, vehicleId, parsed);
        if (fix.ok) publish(fix.state, [fix.event]);
        return fix;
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
