import type { SimulationState } from '../api/types';
import type { Disaster } from '../components/globe/markers';
import type { DisasterFeed } from '../hooks/useDisasters';
import { requestState } from './command-centre/derive';

interface HeroLiveProps {
  state: SimulationState | null;
  disasters: DisasterFeed | null;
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
