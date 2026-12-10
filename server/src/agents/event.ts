import type { AgentEvent } from '../domain/types.js';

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
