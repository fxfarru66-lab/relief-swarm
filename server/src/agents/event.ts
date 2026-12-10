import type { AgentEvent } from '../domain/types.js';

/** Build an agent feed event with an ID derived from its time, agent and key. */
export function agentEvent(
  ts: string,
  agent: AgentEvent['agent'],
  key: string,
  kind: AgentEvent['kind'],
  message: string,
  data?: AgentEvent['data'],
): AgentEvent {
  return { id: [ts, agent, key].join('/'), ts, agent, kind, message, ...(data && { data }) };
}
