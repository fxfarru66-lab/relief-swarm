import type { SimulationState } from '../api/types';
import type { Disaster } from '../components/globe/markers';
import type { DisasterFeed } from '../hooks/useDisasters';
import { requestState } from './command-centre/derive';

interface HeroLiveProps {
  state: SimulationState | null;
  disasters: DisasterFeed | null;
}

/**
 * The hero's "gadget": a frosted-glass emblem with red-hot liquid glowing and
 * slowly churning behind it, like the template's translucent gamepad.
 */
export function LiquidBeacon() {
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
export function chipName(e: Disaster) {
  const place = e.name.includes(' in ') ? e.name.slice(e.name.lastIndexOf(' in ') + 4) : e.name;
  const short = place.split(',')[0].trim();
  return `${e.kind} · ${short.length > 22 ? `${short.slice(0, 21)}…` : short}`;
}

/** Three live numbers under the hero so the first screen shows the system working. */
export function HeroLive({ state, disasters }: HeroLiveProps) {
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
