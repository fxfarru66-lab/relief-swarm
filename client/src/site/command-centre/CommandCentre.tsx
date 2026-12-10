import { forwardRef } from 'react';
import type { Swarm } from '../../hooks/useSwarm';
import { Icon } from '../Icon';
import { kpis, serviceChips } from './derive';
import { OpsMap } from './OpsMap';
import { RequestForm } from './RequestForm';
import { SwarmFeed } from './SwarmFeed';
import { FleetTable, RequestsTable } from './Tables';
import '../../styles/command-centre.css';

const CONNECTION_TEXT = {
  loading: 'Loading the scenario…',
  paused: 'Paused',
  connecting: 'Connecting…',
  live: 'Live — agents working',
  offline: 'Server unreachable',
} as const;

/** The live dashboard: what the swarm sees, decides and does. */
export const CommandCentre = forwardRef<HTMLHeadingElement, { swarm: Swarm }>(
  function CommandCentre({ swarm }, headingRef) {
    const { state, status, feed, connection, error } = swarm;
    const k = state ? kpis(state) : null;
    const running = connection === 'live' || connection === 'connecting';

    return (
      <section id="command-centre" className="cc" aria-labelledby="cc-title">
        <div className="cc-inner">
          <div className="cc-head">
            <div>
              <p className="cc-kicker">Command centre · Chennai flood scenario</p>
              <h2 id="cc-title" ref={headingRef} tabIndex={-1}>
                The swarm, live
              </h2>
              <p>
                Six agents run every few seconds: rain raises flood zones, blocked trucks get
                rerouted, the nearest safe warehouse is picked and the coordinator dispatches.
              </p>
            </div>
            <div className="cc-controls">
              <span className="cc-conn" data-state={connection} role="status">
                {CONNECTION_TEXT[connection]}
              </span>
              <button
                type="button"
                className="btn btn-solid"
                onClick={running ? swarm.pause : swarm.start}
                disabled={connection === 'loading'}
              >
                {running ? 'Pause the swarm' : 'Start the swarm'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => void swarm.step()}
                disabled={!state || running}
              >
                Advance one step
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => void swarm.escalate()}
                disabled={!state}
              >
                Escalate the storm
              </button>
            </div>
          </div>
          {error && (
            <p className="cc-error" role="alert">
              {error}
            </p>
          )}

          <ul className="cc-chips" aria-label="Google services status">
            {serviceChips(status).map((c) => (
              <li key={c.name} className="cc-chip">
                <Icon name={c.icon} />
                {c.name}: <strong>{c.value}</strong>
              </li>
            ))}
          </ul>

          {k && state ? (
            <>
              <dl className="cc-kpis">
                <div className="cc-kpi">
                  <dt>People reached</dt>
                  <dd>
                    {k.peopleReached.toLocaleString('en-IN')}
                    <small>of {(k.peopleReached + k.peopleWaiting).toLocaleString('en-IN')}</small>
                  </dd>
                </div>
                <div className="cc-kpi">
                  <dt>Deliveries done</dt>
                  <dd>
                    {k.delivered}
                    <small>of {k.orders} orders</small>
                  </dd>
                </div>
                <div className="cc-kpi">
                  <dt>Trucks moving</dt>
                  <dd>
                    {k.trucksMoving}
                    <small>of {k.trucks}</small>
                  </dd>
                </div>
                <div className="cc-kpi">
                  <dt>Flood zones</dt>
                  <dd>
                    {k.hazards}
                    <small>max severity {k.maxSeverity}/5</small>
                  </dd>
                </div>
                <div className="cc-kpi">
                  <dt>Routes around floods</dt>
                  <dd>{k.saferRoutes}</dd>
                </div>
                <div className="cc-kpi">
                  <dt>Storm level</dt>
                  <dd>
                    {k.stormLevel}
                    <small>step {state.tick}</small>
                  </dd>
                </div>
              </dl>

              <div className="cc-grid">
                <OpsMap state={state} />
                <SwarmFeed events={feed} />
              </div>
              <div className="cc-grid">
                <FleetTable state={state} />
                <RequestsTable state={state} />
              </div>
              <RequestForm onCreated={() => void swarm.refresh()} />
            </>
          ) : (
            <p className="cc-empty">
              {connection === 'offline'
                ? 'The swarm server could not be reached. Refresh the page to try again.'
                : 'Loading the scenario…'}
            </p>
          )}
        </div>
      </section>
    );
  },
);
