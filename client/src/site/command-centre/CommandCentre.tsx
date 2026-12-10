import { lazy, Suspense } from 'react';
import type { Swarm } from '../../hooks/useSwarm';
import { Helplines } from '../Helplines';
import { Icon } from '../Icon';
import { BriefingPanel } from './BriefingPanel';
import { clock, serviceChips, sitrep } from './derive';
import { DispatchBoard } from './DispatchBoard';
import { RequestForm } from './RequestForm';
import '../../styles/command-centre.css';

// MapLibre and the Google Maps loader are only fetched with the map itself.
const LiveMap = lazy(() => import('./LiveMap'));

/** The live response: what the swarm sees and does, in plain words and on a real map. */
export function CommandCentre({ swarm }: { swarm: Swarm }) {
  const { state, status, connection, error } = swarm;
  const live = connection === 'live';
  const report = state ? sitrep(state) : [];
  const latest = report.at(-1)?.startsWith('Latest decision') ? report.at(-1) : '';

  return (
    <section id="command-centre" className="cc" aria-labelledby="cc-title">
      <div className="cc-inner">
        <div className="cc-head" data-reveal="">
          <div>
            <p className="cc-kicker">Command centre · simulated scenario</p>
            <h2 id="cc-title">Chennai cyclone response</h2>
            <p>
              Every few seconds the agents read the weather, check every truck, pick the nearest
              stocked warehouse and send relief down a road that is still open. Nobody presses a
              button.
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
              className="btn-glass btn-glass--dark"
              onClick={() => void swarm.escalate()}
              disabled={!state}
            >
              Simulate a stronger storm
            </button>
            <button
              type="button"
              className="btn-glass"
              onClick={() => void swarm.incident()}
              disabled={!state}
            >
              Generate a disaster
            </button>
          </div>
        </div>
        {error && (
          <p className="cc-error" role="alert">
            {error}
          </p>
        )}

        {state ? (
          <>
            <section className="cc-panel cc-sitrep" aria-labelledby="sitrep-title" data-reveal="">
              <h3 id="sitrep-title">Situation report</h3>
              <ul>
                {report.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="sr-only" aria-live="polite">
                {latest}
              </p>
            </section>
            <div data-reveal="">
              <BriefingPanel />
            </div>
            <div data-reveal="">
              <Suspense fallback={<p className="cc-panel">Loading the map…</p>}>
                <LiveMap state={state} rainfall={status?.rainfall} />
              </Suspense>
            </div>
            <div data-reveal="">
              <DispatchBoard state={state} />
            </div>
            <div data-reveal="">
              <RequestForm onCreated={() => void swarm.refresh()} />
            </div>
          </>
        ) : (
          <p className="cc-empty">
            {connection === 'offline'
              ? 'The swarm server could not be reached. Refresh the page to try again.'
              : 'Loading the scenario…'}
          </p>
        )}

        <ul className="cc-chips" aria-label="Google services in use" data-reveal="">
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
