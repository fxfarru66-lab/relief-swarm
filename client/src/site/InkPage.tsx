import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SimulationState } from '../api/types';
import { Globe } from '../components/globe/Globe';
import {
  markersFromDisasters,
  markersFromState,
  SCENARIO_AREA,
  type Disaster,
  type GlobeFocus,
  type GlobeMarker,
} from '../components/globe/markers';
import { useMoltenInk } from '../fx/useMoltenInk';
import type { DisasterFeed } from '../hooks/useDisasters';
import { requestState } from './command-centre/derive';
import { Icon } from './Icon';
import { MANIFESTO, TAGLINE, TILES, TITLE } from './content';
import '../styles/hazard-ink.css';

interface Props {
  state: SimulationState | null;
  disasters: DisasterFeed | null;
  skipLoader: boolean;
  /** The command centre, rendered between the manifesto and the agents grid. */
  children: ReactNode;
}

/**
 * The hero's "gadget": a frosted-glass emblem with red-hot liquid glowing and
 * slowly churning behind it, like the template's translucent gamepad.
 */
function LiquidBeacon() {
  return (
    <div className="beacon">
      <div className="beacon-liquid">
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="beacon-glass">
        <svg viewBox="0 0 100 100">
          <path
            d="M50 14 88 80a4 4 0 0 1-3.5 6h-69A4 4 0 0 1 12 80Z"
            fill="none"
            stroke="#fff"
            strokeWidth="6"
            strokeLinejoin="round"
          />
          <g fill="#fff">
            <circle cx="50" cy="60" r="6" />
            <circle cx="36" cy="72" r="4.5" />
            <circle cx="64" cy="72" r="4.5" />
            <circle cx="50" cy="42" r="4.5" />
          </g>
        </svg>
      </div>
    </div>
  );
}

/** "Flood in Malaysia" → "Flood · Malaysia"; named storms keep their name. */
function chipName(e: Disaster) {
  const place = e.name.includes(' in ') ? e.name.slice(e.name.lastIndexOf(' in ') + 4) : e.name;
  const short = place.split(',')[0].trim();
  return `${e.kind} · ${short.length > 22 ? `${short.slice(0, 21)}…` : short}`;
}

/** Three live numbers under the hero so the first screen shows the system working. */
function HeroLive({ state, disasters }: Pick<Props, 'state' | 'disasters'>) {
  const live = disasters?.source === 'gdacs' ? disasters.events.length : null;
  const trucks = state?.vehicles.length;
  const waiting = state?.requests.filter((q) => requestState(state, q.id) !== 'delivered').length;
  return (
    <ul className="ink-live" aria-label="Right now">
      <li>
        <b>{live ?? '—'}</b> {live === null ? 'live feed reconnecting' : 'disasters live worldwide'}
      </li>
      <li>
        <b>{trucks ?? '—'}</b> relief trucks on the road
      </li>
      <li>
        <b>{waiting ?? '—'}</b> requests being routed
      </li>
    </ul>
  );
}

const DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const since = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : DAY.format(d);
};

/**
 * The one-page site in the Molten Ink layout: hero → live globe of real
 * disasters (grows full bleed and flies to one as you scroll) → problem
 * statement → command centre → agents & Google services → "Report a need".
 */
export function InkPage({ state, disasters, skipLoader, children }: Props) {
  const events = useMemo(() => disasters?.events ?? [], [disasters]);
  const choices = useMemo(
    () => [
      ...events.slice(0, 4).map((e) => ({
        id: e.id,
        name: chipName(e),
        focus: { ...e, label: `${e.kind}, ${e.name}` },
      })),
      { id: 'scenario', name: 'Chennai scenario', focus: SCENARIO_AREA },
    ],
    [events],
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const picked = choices.find((c) => c.id === chosen) ?? choices[0];
  const event = events.find((e) => e.id === picked.id);

  const [flying, setFlying] = useState(false);
  const flyingRef = useRef(false);
  const setFly = useCallback((on: boolean) => {
    flyingRef.current = on;
    setFlying(on);
  }, []);
  // Scrolling into the globe flies in once; scrolling back never yanks it out again.
  const arrived = useRef(false);
  const onReel = useCallback(
    (k: number) => {
      if (k > 0.35 && !arrived.current) {
        arrived.current = true;
        if (!flyingRef.current) setFly(true);
      }
    },
    [setFly],
  );
  const ink = useMoltenInk({ skipLoader, tiles: TILES, onReel });

  // Stable marker list: only changes when hazards, warehouses or the feed do.
  const markerJson = JSON.stringify([
    ...markersFromDisasters(events),
    ...(state ? markersFromState(state) : []),
  ]);
  const markers = useMemo(() => JSON.parse(markerJson) as GlobeMarker[], [markerJson]);
  const focus: GlobeFocus | null = flying ? picked.focus : null;
  const top = events[0];
  const home = useMemo(() => (top ? { lat: top.lat, lng: top.lng } : null), [top]);
  const serious = events.filter((e) => e.alert !== 'Green').length;

  return (
    <div ref={ink.root} className="ink-root">
      <header ref={ink.hero} className="ink-hero">
        <div ref={ink.loader} className="ink-loader" aria-hidden="true">
          <canvas ref={ink.loaderCanvas} />
        </div>
        <div className="ink-head" id="top">
          <h1 className="ink-mark">
            <span className="sr-only">{TITLE}</span>
            <span ref={ink.name} className="ink-name" aria-hidden="true">
              ReliefSwarm
            </span>
            <span ref={ink.script} className="ink-script" aria-hidden="true">
              live
            </span>
          </h1>
          <p className="ink-tag">{TAGLINE}</p>
          <a className="ink-cta btn-glass" href="#command-centre">
            Open the command centre <span aria-hidden="true">→</span>
          </a>
          <HeroLive state={state} disasters={disasters} />
        </div>
        <canvas ref={ink.ink} className="ink-inkc" aria-hidden="true" />
        <div ref={ink.gadget} className="ink-gadget" aria-hidden="true" style={{ opacity: 0 }}>
          <LiquidBeacon />
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <section ref={ink.reel} id="live-map" className="ink-reel" aria-labelledby="reel-title">
          <div className="ink-reel-pin">
            <div ref={ink.reelCard} className="ink-reel-card">
              <Globe markers={markers} focus={focus} home={home} />
              <div className="ink-reel-cap">
                <small>
                  {disasters?.source === 'gdacs'
                    ? `Live · GDACS · ${events.length} disasters active, ${serious} orange or red`
                    : 'Live disaster feed unavailable — showing the scenario'}
                </small>
                <h2 id="reel-title">Disasters happening right now.</h2>
                <p>
                  {event
                    ? `${event.kind} · ${event.name} · ${event.alert} alert · since ${since(event.from)}`
                    : SCENARIO_AREA.label}
                  {event?.report && (
                    <>
                      {' · '}
                      <a href={event.report} target="_blank" rel="noreferrer">
                        GDACS report
                      </a>
                    </>
                  )}
                </p>
                <div className="ink-chips" role="group" aria-label="Fly the globe to">
                  {choices.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="chip"
                      aria-pressed={flying && picked.id === c.id}
                      onClick={() => {
                        setChosen(c.id);
                        setFly(true);
                      }}
                    >
                      {c.name}
                    </button>
                  ))}
                  {flying && (
                    <button type="button" className="chip" onClick={() => setFly(false)}>
                      Whole planet
                    </button>
                  )}
                </div>
                <p className="sr-only" aria-live="polite">
                  {focus ? `Showing ${focus.label}` : 'Showing the whole planet'}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section ref={ink.about} className="ink-about" aria-labelledby="problem-title">
          <svg
            className="ink-about-edge"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              ref={ink.edge}
              d="M0,100 C25,15 75,15 100,100 L100,101 L0,101 Z"
              fill="var(--brand)"
            />
          </svg>
          <div className="ink-about-body">
            <h2 id="problem-title" className="ink-kicker">
              The problem we solve
            </h2>
            <p className="ink-manifesto">
              {MANIFESTO.map((line) => (
                <span key={line}>
                  <i data-line="">{line}</i>
                </span>
              ))}
            </p>
            <p className="ink-context" data-reveal="">
              When a disaster strikes, relief rarely fails for lack of supplies — it fails because
              roads close, trucks get stuck and nobody sees the whole picture. The command centre
              below replays one response end to end: a cyclone flooding south-west Chennai, as
              Cyclone Michaung did in December 2023.
            </p>
          </div>
        </section>

        {children}

        <section ref={ink.works} id="agents" className="ink-works" aria-labelledby="agents-title">
          <canvas ref={ink.worksCanvas} className="ink-works-c" aria-hidden="true" />
          <h2 id="agents-title">Six agents. Six Google services.</h2>
          <p>
            Each agent owns one part of the problem statement. Google Cloud gives them a brain, eyes
            on the roads and the sky, a memory and a place to run.
          </p>
          <ul className="ink-grid">
            {TILES.map((t) => (
              <li key={t.name} className="ink-card" data-card="">
                <article>
                  <Icon name={t.icon} />
                  <span className="ink-kind">{t.kind}</span>
                  <h3>{t.name}</h3>
                  <p>{t.does}</p>
                </article>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer ref={ink.foot} className="ink-foot">
        <canvas ref={ink.footCanvas} className="ink-foot-c" aria-hidden="true" />
        <h2 className="ink-sign">
          <a href="#report">
            <b ref={ink.sign}>Report a need</b>
          </a>
        </h2>
        <div className="ink-foot-row">
          <span>Built with Gemini, Google Maps Platform, Cloud Run and Firestore</span>
          <span>Live disasters: GDACS (UN/EU)</span>
          <span>Emergency in India: call 112</span>
        </div>
      </footer>
    </div>
  );
}
