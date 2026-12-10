import { agentEvent } from '../agents/event.js';
import { createRoutePlanner } from '../agents/routePlanner.js';
import { ruleCoordinator } from '../agents/ruleCoordinator.js';
import { weatherSentinel } from '../agents/weatherSentinel.js';
import {
  requestInputSchema,
  type AgentEvent,
  type RequestInput,
  type SimulationState,
} from '../domain/types.js';
import { updateJourneys } from './journeys.js';
import { createScenario, readingsAt, simulationTime } from './scenario.js';

function freezeSnapshot<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freezeSnapshot(child);
  }
  return value;
}

export function createSimulation(seed: number) {
  const { weatherTimeline, ...scenario } = createScenario(seed);
  let sequence = 0;
  function appendEvents(history: AgentEvent[], events: AgentEvent[]) {
    return [
      ...history,
      ...events.map((event) => ({ ...event, id: `${++sequence}/${event.id}` })),
    ].slice(-250);
  }
  const ts = simulationTime(0);
  const initialWeather = weatherSentinel(readingsAt(weatherTimeline, 0, 0), ts);
  let state: SimulationState = freezeSnapshot({
    ...scenario,
    tick: 0,
    stormLevel: 0,
    ts,
    hazards: initialWeather.hazards,
    events: appendEvents([], initialWeather.events),
    orders: [],
    routes: [],
  });

  function update(tick: number, stormLevel: number, move: boolean) {
    const ts = simulationTime(tick);
    const weather = weatherSentinel(readingsAt(weatherTimeline, tick, stormLevel), ts);
    const current = { ...state, tick, ts, stormLevel, hazards: weather.hazards };
    const plan = createRoutePlanner(current.roadGraph, current.hazards, ts);
    const journeys = updateJourneys(current, plan, move);
    const dispatch = ruleCoordinator({ ...current, ...journeys }, plan);
    state = freezeSnapshot({
      ...current,
      ...dispatch,
      events: appendEvents(state.events, [
        ...weather.events,
        ...journeys.events,
        ...dispatch.events,
      ]),
    });
    return state;
  }
  return {
    get state() {
      return state;
    },
    tick() {
      return update(state.tick + 1, state.stormLevel, true);
    },
    // Escalation updates closures and dispatch immediately, with the clock and trucks held in place.
    escalateStorm() {
      return update(state.tick, state.stormLevel + 1, false);
    },
    addRequest(input: RequestInput) {
      const request = {
        ...requestInputSchema.parse(input),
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
      state = freezeSnapshot({
        ...state,
        requests: [...state.requests, request],
        events: appendEvents(state.events, [event]),
      });
      return request;
    },
  };
}
