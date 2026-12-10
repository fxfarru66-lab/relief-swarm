import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import type { SimulationState } from '../domain/types.js';
import { LruCache } from '../lib/lruCache.js';
import { logger } from '../lib/logger.js';
import { redactSecrets } from '../security/redactor.js';
import type { GeminiJsonModel } from '../services/gemini.js';
import { outstandingRequests } from './dispatch.js';

/** The numbers a commander needs; built only from server-side state, never user text. */
export interface BriefingFacts {
  stormLevel: number;
  hazards: { name: string; cause: string; severity: number }[];
  requestsWaiting: number;
  peopleWaiting: number;
  trucksMoving: number;
  trucksIdle: number;
  ordersInProgress: number;
  routesAvoidingHazards: number;
}

export const briefingSchema = z.strictObject({
  headline: z.string().min(1).max(160),
  risks: z.array(z.string().min(1).max(200)).min(1).max(3),
  actions: z.array(z.string().min(1).max(200)).min(1).max(3),
});
export type Briefing = z.infer<typeof briefingSchema> & { source: 'gemini' | 'rules' };

/** The same shape as `briefingSchema`, in the form Gemini's structured output expects. */
const responseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING, description: 'One sentence, under 160 characters.' },
    risks: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: '1', maxItems: '3' },
    actions: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: '1', maxItems: '3' },
  },
  required: ['headline', 'risks', 'actions'],
  propertyOrdering: ['headline', 'risks', 'actions'],
};

const SYSTEM = `You brief a disaster-relief commander. Use only the JSON facts given. Be concrete and calm. No markdown, no speculation beyond the facts.`;

/** Summarize hazards, unmet requests, fleet activity and orders for the command briefing. */
export function briefingFacts(state: SimulationState): BriefingFacts {
  const waiting = outstandingRequests(state);
  return {
    stormLevel: state.stormLevel,
    hazards: [...state.hazards]
      .sort((a, b) => b.severity - a.severity)
      .slice(0, 5)
      .map(({ name, cause, severity }) => ({ name, cause, severity })),
    requestsWaiting: waiting.length,
    peopleWaiting: waiting.reduce((sum, r) => sum + r.peopleAffected, 0),
    trucksMoving: state.vehicles.filter((v) => v.status !== 'idle').length,
    trucksIdle: state.vehicles.filter((v) => v.status === 'idle').length,
    ordersInProgress: state.orders.filter((o) => o.stage !== 'delivered').length,
    routesAvoidingHazards: state.routes.filter((r) => r.avoidedHazardIds.length > 0).length,
  };
}

/** Deterministic briefing used offline, in tests, and whenever Gemini fails. */
export function ruleBriefing(f: BriefingFacts): Briefing {
  const worst = f.hazards[0];
  const headline = worst
    ? `${f.hazards.length} active hazard${f.hazards.length === 1 ? '' : 's'}; worst is ${worst.name} (severity ${worst.severity}).`
    : 'No active hazards; the fleet is clearing remaining requests.';
  const risks = [
    f.peopleWaiting
      ? `${f.peopleWaiting} people across ${f.requestsWaiting} request${f.requestsWaiting === 1 ? '' : 's'} are still waiting.`
      : 'Every known request has a delivery assigned.',
  ];
  if (f.stormLevel > 0) risks.push(`Storm level ${f.stormLevel}: more roads may close.`);
  const actions = [
    f.trucksIdle && f.requestsWaiting
      ? `Dispatch the ${f.trucksIdle} idle truck${f.trucksIdle === 1 ? '' : 's'} to the largest waiting requests.`
      : f.trucksMoving
        ? `Keep the ${f.trucksMoving} moving truck${f.trucksMoving === 1 ? '' : 's'} on their safe routes.`
        : 'All trucks are at their depots; hold them ready for new requests.',
  ];
  if (f.routesAvoidingHazards)
    actions.push(
      `${f.routesAvoidingHazards} route${f.routesAvoidingHazards === 1 ? '' : 's'} already detour around hazards; recheck them as rain changes.`,
    );
  return { headline, risks, actions, source: 'rules' };
}

/**
 * Situation briefing from Gemini structured output, falling back to `ruleBriefing`.
 * Answers are cached by the facts themselves, so an unchanged situation never calls
 * Gemini twice and a busy page cannot burn the quota.
 */
export function createBriefingAgent(
  model: GeminiJsonModel,
  cache = new LruCache<Briefing>(32, 300_000),
) {
  return async function briefing(state: SimulationState): Promise<Briefing> {
    const facts = briefingFacts(state);
    if (!model.available) return ruleBriefing(facts);
    const cached = cache.get(facts);
    if (cached) return cached;
    try {
      const raw = await model.generateJson(
        JSON.stringify(facts),
        responseSchema,
        SYSTEM,
        AbortSignal.timeout(8000),
      );
      const result: Briefing = { ...briefingSchema.parse(raw), source: 'gemini' };
      cache.set(facts, result);
      return result;
    } catch (error) {
      const reason = redactSecrets(error instanceof Error ? error.message : 'unknown error');
      logger.warn({ reason: reason.slice(0, 300) }, 'Gemini briefing fell back to rules');
      return ruleBriefing(facts);
    }
  };
}
export type BriefingAgent = ReturnType<typeof createBriefingAgent>;
