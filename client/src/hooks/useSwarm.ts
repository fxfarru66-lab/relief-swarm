import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import {
  isSimulationState,
  type AgentEvent,
  type ServiceStatus,
  type SimulationState,
} from '../api/types';

export type Connection = 'loading' | 'paused' | 'connecting' | 'live' | 'offline';

const FEED_SIZE = 40;

function parse(data: unknown): unknown {
  try {
    return typeof data === 'string' ? (JSON.parse(data) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * The live swarm: loads a snapshot, then (while `live`) follows `/api/stream`.
 * The server only advances the simulation while at least one stream is open,
 * so pausing here genuinely pauses the swarm for this visitor.
 */
export function useSwarm() {
  const [state, setState] = useState<SimulationState | null>(null);
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [connection, setConnection] = useState<Connection>('loading');
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  const refreshStatus = useCallback(() => {
    api
      .status()
      .then(setStatus)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .state(controller.signal)
      .then((s) => {
        setState(s);
        setConnection((c) => (c === 'loading' ? 'paused' : c));
      })
      .catch(() => {
        if (!controller.signal.aborted) setConnection((c) => (c === 'loading' ? 'offline' : c));
      });
    api
      .status(controller.signal)
      .then(setStatus)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const stop = useCallback(() => {
    sourceRef.current?.close();
    sourceRef.current = null;
  }, []);

  const pause = useCallback(() => {
    stop();
    setConnection('paused');
  }, [stop]);

  const start = useCallback(() => {
    if (sourceRef.current || typeof EventSource === 'undefined') return;
    const source = new EventSource('/api/stream');
    sourceRef.current = source;
    setConnection('connecting');
    const onState = (e: MessageEvent) => {
      const next = parse(e.data);
      if (isSimulationState(next)) {
        setState(next);
        setConnection('live');
      }
    };
    source.addEventListener('snapshot', onState);
    source.addEventListener('state', onState);
    source.addEventListener('events', () => refreshStatus());
    source.onerror = () => {
      // EventSource retries by itself; report it until the next frame arrives.
      setConnection(source.readyState === EventSource.CLOSED ? 'offline' : 'connecting');
    };
  }, [refreshStatus]);

  useEffect(() => stop, [stop]);

  const run = useCallback(
    async (action: () => Promise<SimulationState>) => {
      setError(null);
      try {
        setState(await action());
        refreshStatus();
      } catch {
        setError('The swarm did not respond. Please try again.');
      }
    },
    [refreshStatus],
  );

  const feed: AgentEvent[] = state ? state.events.slice(-FEED_SIZE).reverse() : [];

  return {
    state,
    status,
    feed,
    connection,
    error,
    start,
    pause,
    step: () => run(api.tick),
    escalate: () => run(api.escalate),
    refresh: () => run(() => api.state()),
  };
}

export type Swarm = ReturnType<typeof useSwarm>;
