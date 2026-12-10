import type { Content, Part } from '@google/genai';
import type { SimulationState } from '../domain/types.js';
import { logger } from '../lib/logger.js';
import { redactSecrets } from '../security/redactor.js';
import type { GeminiClient } from '../services/gemini.js';
import { decisionTools } from './coordinatorTools.js';
import { outstandingRequests } from './dispatch.js';
import { agentEvent } from './event.js';
import { coordinatorTools, plainText, systemPrompt } from './prompts.js';
import type { PlanRoute } from './routePlanner.js';
import { ruleCoordinator } from './ruleCoordinator.js';

/** Coordinate dispatches with Gemini and fall back to rules if it cannot finish. */
export async function geminiCoordinator(
  initial: SimulationState,
  plan: PlanRoute,
  client: GeminiClient,
  reroutes: string[] = [],
) {
  const tools = decisionTools(initial, plan);
  const requests = outstandingRequests(initial);
  if (!reroutes.length && (!requests.length || !initial.vehicles.some((v) => v.status === 'idle')))
    return tools.state;
  async function fallback() {
    const staged = tools.state;
    const result = await ruleCoordinator(staged, plan);
    return {
      ...result,
      events: [
        ...staged.events,
        agentEvent(
          initial.ts,
          'coordinator',
          'fallback',
          'info',
          'Coordinator running in rule-based mode',
        ),
        ...result.events,
      ],
    };
  }
  if (!client.available) return fallback();
  const history: Content[] = [
    {
      role: 'user',
      parts: [
        {
          text: JSON.stringify({
            reroutes,
            requests: requests.map((r) => ({ id: r.id, note: r.note && plainText(r.note) })),
          }),
        },
      ],
    },
  ];
  const controller = new AbortController();
  async function decide() {
    for (let round = 0; round < 6; round++) {
      controller.signal.throwIfAborted();
      const reply = await client.generate(
        history,
        coordinatorTools,
        systemPrompt,
        controller.signal,
      );
      controller.signal.throwIfAborted();
      history.push(reply); // Preserve model parts, including thought signatures, for the next round.
      const explanation = plainText(
        reply.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text)
          .join(' ') ?? '',
      );
      const calls = reply.parts?.flatMap((p) => (p.functionCall ? [p.functionCall] : [])) ?? [];
      if (!calls.length) {
        if (!explanation && !tools.state.events.some((e) => e.agent === 'coordinator'))
          throw new Error('Gemini returned no decision');
        if (
          explanation &&
          (reroutes.length || !tools.state.events.some((e) => e.agent === 'coordinator'))
        ) {
          tools.state.events.push(
            agentEvent(initial.ts, 'coordinator', 'summary', 'decision', explanation),
          );
        }
        return tools.state;
      }
      const parts: Part[] = [];
      for (const call of calls) {
        controller.signal.throwIfAborted();
        const response = await tools.execute(call, explanation, controller.signal);
        parts.push({ functionResponse: { id: call.id, name: call.name, response } });
      }
      history.push({ role: 'user', parts });
    }
    if (!tools.state.events.some((e) => e.agent === 'coordinator'))
      throw new Error('Decision budget exhausted');
    return tools.state;
  }
  let timer: NodeJS.Timeout | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('Decision timed out'));
      }, 8000);
    });
    return await Promise.race([decide(), deadline]);
  } catch (error) {
    // Log why Gemini was skipped, with any credential-looking text redacted.
    const reason = redactSecrets(error instanceof Error ? error.message : 'unknown error').slice(
      0,
      300,
    );
    logger.warn({ reason }, 'Gemini coordinator fell back to rule-based mode');
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}
