import type { Swarm } from '../../hooks/useSwarm';
import { Icon } from '../Icon';
import { Helplines } from '../Helplines';
import { clock, kpis, serviceChips, sitrep } from './derive';
import { OpsMap } from './OpsMap';
import { RequestForm } from './RequestForm';
import { SwarmFeed } from './SwarmFeed';
import { FleetTable, RequestsTable, WarehouseTable } from './Tables';
import '../../styles/command-centre.css';

/** The live dashboard: what the swarm sees, decides and does. It runs by itself. */
export function CommandCentre({ swarm }: { swarm: Swarm }) {
  const { state, status, feed, connection, error } = swarm;
  const k = state ? kpis(state) : null;
  const live = connection === 'live';

  return (
    <section id="command-centre" className="cc" aria-labelledby="cc-title">
      <div className="cc-inner">
        <div className="cc-head">
          <div>
            <p className="cc-kicker">Command centre · simulated monsoon flood, south Chennai</p>
            <h2 id="cc-title">Chennai flood response</h2>
            <p>
              Every few seconds the agents read the rain, check every truck, pick the nearest
              stocked warehouse and dispatch relief on a dry road. Nobody presses a button.
            </p>
          </div>
          <div className="cc-controls">
            <span className="cc-conn" data-state={live ? 'live' : connection} role="status">
              {live && state
                ? `Live · ${clock(state.ts)} IST`
                : connection === 'offline'
                  ? 'Offline'
                  : 'Connecting…'}
            </span>
            <button
              type="button"
              className="btn btn-solid"
              onClick={() => void swarm.escalate()}
              disabled={!state}
            >
              Simulate heavier rain
            </button>
          </div>
        </div>
        {error && (
          <p className="cc-error" role="alert">
            {error}
          </p>
        )}

        {k && state ? (
          <>
            <section className="cc-panel cc-sitrep" aria-labelledby="sitrep-title">
              <h3 id="sitrep-title">Situation report</h3>
              <ul>
                {sitrep(state).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>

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
                  <small>worst {k.maxSeverity}/5</small>
                </dd>
              </div>
              <div className="cc-kpi">
                <dt>Routes around floods</dt>
                <dd>{k.saferRoutes}</dd>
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
            <WarehouseTable state={state} />
            <RequestForm onCreated={() => void swarm.refresh()} />
          </>
        ) : (
          <p className="cc-empty">
            {connection === 'offline'
              ? 'The swarm server could not be reached. Refresh the page to try again.'
              : 'Loading the scenario…'}
          </p>
        )}

        <ul className="cc-chips" aria-label="Google services in use">
          {serviceChips(status).map((c) => (
            <li key={c.name} className="cc-chip">
              <Icon name={c.icon} />
              {c.name}: <strong>{c.value}</strong>
            </li>
          ))}
        </ul>
        <Helplines />
      </div>
    </section>
  );
}
