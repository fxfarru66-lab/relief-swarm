import type { AgentEvent } from '../../api/types';
import { AGENT_LABEL } from '../content';
import { clock } from './derive';

const KIND_LABEL: Record<AgentEvent['kind'], string> = {
  info: 'Update',
  warning: 'Warning',
  decision: 'Decision',
  action: 'Action',
};

/** What the agents are saying, newest first. Only decisions and warnings are announced. */
export function SwarmFeed({ events }: { events: readonly AgentEvent[] }) {
  const latest = events.find((e) => e.kind === 'decision' || e.kind === 'warning');
  return (
    <section className="cc-panel cc-feed" aria-labelledby="swarm-feed-title">
      <header>
        <div>
          <h3 id="swarm-feed-title">Swarm feed</h3>
          <p className="cc-sub">Agents talking to each other, newest first</p>
        </div>
      </header>
      <p className="sr-only" aria-live="polite">
        {latest ? `${AGENT_LABEL[latest.agent]}: ${latest.message}` : ''}
      </p>
      {events.length ? (
        <ol>
          {events.map((e) => (
            <li key={e.id} className="cc-event" data-kind={e.kind}>
              <div className="cc-event-meta">
                <strong>{AGENT_LABEL[e.agent]}</strong>
                <span>{KIND_LABEL[e.kind]}</span>
                <time dateTime={e.ts}>{clock(e.ts)} IST</time>
              </div>
              <p>{e.message}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="cc-empty">No agent messages yet. Start the swarm to see them work.</p>
      )}
    </section>
  );
}
