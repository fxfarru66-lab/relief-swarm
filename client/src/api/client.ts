import {
  isSimulationState,
  type Briefing,
  type ReliefRequest,
  type RequestInput,
  type ServiceStatus,
  type SimulationState,
} from './types';
import type { DisasterFeed } from '../hooks/useDisasters';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const b = (body ?? {}) as { error?: string; fieldErrors?: Record<string, string[]> };
    throw new ApiError(b.error ?? 'Request failed', response.status, b.fieldErrors ?? {});
  }
  return body as T;
}

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

async function expectState(promise: Promise<unknown>): Promise<SimulationState> {
  const value = await promise;
  if (!isSimulationState(value)) throw new ApiError('Unexpected response', 502);
  return value;
}

export const api = {
  state: (signal?: AbortSignal) => expectState(call('/api/state', { signal })),
  status: (signal?: AbortSignal) => call<ServiceStatus>('/api/status', { signal }),
  escalate: () => expectState(call('/api/sim/escalate', post())),
  incident: () => expectState(call('/api/sim/incident', post())),
  addRequest: (input: RequestInput) => call<ReliefRequest>('/api/requests', post(input)),
  disasters: (signal?: AbortSignal) => call<DisasterFeed>('/api/disasters', { signal }),
  briefing: () => call<Briefing>('/api/briefing'),
  config: (signal?: AbortSignal) => call<{ mapsKey: string | null }>('/api/config', { signal }),
};
