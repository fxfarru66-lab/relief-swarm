import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SimulationState } from '../api/types';
import { Globe } from '../components/globe/Globe';
import { AFFECTED_AREA, markersFromState, type GlobeMarker } from '../components/globe/markers';
import { useMoltenInk } from '../fx/useMoltenInk';
import { Icon } from './Icon';
import { MANIFESTO, TAGLINE, TILES, TITLE } from './content';
import '../styles/hazard-ink.css';

interface Props {
  state: SimulationState | null;
  skipLoader: boolean;
  /** The command centre, rendered between the manifesto and the agents grid. */
  children: ReactNode;
}

/** Floating flood-warning sign: the hero's "gadget". */
function FloodSign() {
  return (
    <svg viewBox="0 0 200 200">
      <rect
        x="30"
        y="30"
        width="140"
        height="140"
        rx="18"
        transform="rotate(45 100 100)"
        fill="#0d0d0d"
      />
      <rect
        x="42"
        y="42"
        width="116"
        height="116"
        rx="11"
        transform="rotate(45 100 100)"
        fill="none"
        stroke="#f6d400"
        strokeWidth="5"
      />
      <path d="M76 106 100 84l24 22v16H76Z" fill="#f6d400" />
      <path
        d="M60 132q10-9 20 0t20 0 20 0 20 0M72 148q7-6 14 0t14 0 14 0"
        fill="none"
        stroke="#f6d400"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * The one-page site in the Molten Ink layout: hero → live globe (grows full
 * bleed and flies to Chennai as you scroll) → problem statement → command
 * centre → agents & Google services → "Report a need".
 */
export function InkPage({ state, skipLoader, children }: Props) {
  const [focused, setFocused] = useState(false);
  const focusedRef = useRef(false);
  const setFocus = useCallback((on: boolean) => {
    focusedRef.current = on;
    setFocused(on);
  }, []);
  // Hysteresis so the globe doesn't flip back and forth around one scroll position.
  const onReel = useCallback(
    (k: number) => {
      if (k > 0.55 && !focusedRef.current) setFocus(true);
      else if (k < 0.2 && focusedRef.current) setFocus(false);
    },
    [setFocus],
  );
  const ink = useMoltenInk({ skipLoader, onReel });

  // A stable marker list that only changes when the hazards or warehouses do,
  // so the globe doesn't rebuild its markers on every tick.
  const markerJson = JSON.stringify(state ? markersFromState(state) : []);
  const markers = useMemo(() => JSON.parse(markerJson) as GlobeMarker[], [markerJson]);

  return (
    <div ref={ink.root} className="ink-root">
      <header ref={ink.hero} className="ink-hero">
        <div ref={ink.loader} className="ink-loader" aria-hidden="true">
          <canvas ref={ink.loaderCanvas} />
        </div>
        <nav className="ink-nav" aria-label="Primary">
          <a className="ink-logo" href="#top" aria-label="ReliefSwarm, back to top">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <g fill="currentColor">
                <circle cx="12" cy="12" r="3.2" />
                <circle cx="5" cy="5" r="3" />
                <circle cx="19" cy="5" r="3" />
                <circle cx="5" cy="19" r="3" />
                <circle cx="19" cy="19" r="3" />
              </g>
            </svg>
            <span aria-hidden="true">ReliefSwarm</span>
          </a>
          <ul className="ink-pills">
            <li>
              <a className="ink-pill" href="#live-map">
                Live map
              </a>
            </li>
            <li>
              <a className="ink-pill" href="#command-centre">
                Command centre
              </a>
            </li>
            <li>
              <a className="ink-pill" href="#agents">
                Agents
              </a>
            </li>
          </ul>
        </nav>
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
          <a className="ink-cta" href="#command-centre">
            Open the command centre <span aria-hidden="true">→</span>
          </a>
        </div>
        <canvas ref={ink.ink} className="ink-inkc" aria-hidden="true" />
        <div ref={ink.gadget} className="ink-gadget" aria-hidden="true" style={{ opacity: 0 }}>
          <FloodSign />
        </div>
        <div className="ink-cue" aria-hidden="true">
          <svg width="40" height="70" viewBox="0 0 40 70">
            <line
              x1="20"
              y1="0"
              x2="20"
              y2="44"
              stroke="#0d0d0d"
              strokeWidth="2"
              strokeDasharray="2 5"
              strokeLinecap="round"
            />
            <path
              d="M20 44 C34 48 38 60 28 66 C22 70 12 69 8 63 C3 55 9 47 20 44 Z"
              fill="#0d0d0d"
            />
          </svg>
          Scroll
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <section ref={ink.reel} id="live-map" className="ink-reel" aria-labelledby="reel-title">
          <div className="ink-reel-pin">
            <div ref={ink.reelCard} className="ink-reel-card">
              <Globe markers={markers} focus={focused ? AFFECTED_AREA : null} />
              <div className="ink-reel-cap">
                <small>Live map · {focused ? 'Chennai, India' : 'Earth'}</small>
                <h2 id="reel-title">Where the water rises.</h2>
                <p>
                  Keep scrolling and the globe flies to the flooded city. Red marks the flood zones
                  the Weather Sentinel raised; teal marks relief warehouses.
                </p>
                <ul className="ink-legend" aria-label="Globe legend">
                  <li style={{ ['--dot' as string]: '#ff3b30' }}>Flood zone</li>
                  <li style={{ ['--dot' as string]: '#2dd4bf' }}>Warehouse</li>
                </ul>
                <button type="button" className="btn" onClick={() => setFocus(!focused)}>
                  {focused ? 'Back to the whole planet' : 'Fly to the affected area'}
                </button>
                <p className="sr-only" aria-live="polite">
                  {focused ? `Showing ${AFFECTED_AREA.label}` : 'Showing the whole planet'}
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
            <path ref={ink.edge} d="M0,100 C25,15 75,15 100,100 L100,101 L0,101 Z" fill="#f6d400" />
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
            <p className="ink-context">
              Chennai has flooded again and again — in 2015, and after Cyclone Michaung in December
              2023 — with roads cut while supplies waited in warehouses. ReliefSwarm replays a
              monsoon flood over the city&apos;s south-west, from Guindy to Adyar, to show how the
              agents respond.
            </p>
          </div>
        </section>

        {children}

        <section id="agents" className="ink-works" aria-labelledby="agents-title">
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
          <span>Emergency in India: call 112</span>
          <span>© 2026 ReliefSwarm</span>
        </div>
      </footer>
    </div>
  );
}
