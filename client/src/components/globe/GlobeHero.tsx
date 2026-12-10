import { useEffect, useRef, useState } from 'react';
import { Globe } from './Globe';
import { markersFromState, type GlobeFocus, type GlobeMarker } from './markers';

/** The affected area of the seeded scenario. */
export const AFFECTED_AREA: GlobeFocus = {
  lat: 13.05,
  lng: 80.24,
  label: 'Chennai, India — flood-affected area',
};

function isSnapshot(value: unknown): value is Parameters<typeof markersFromState>[0] {
  const v = value as { hazards?: unknown; suppliers?: unknown } | null;
  return Boolean(v && Array.isArray(v.hazards) && Array.isArray(v.suppliers));
}

/**
 * Hero globe that flies to the affected area as the visitor scrolls into the page
 * (or presses the button), and pins live flood zones and relief warehouses.
 */
export function GlobeHero() {
  const [markers, setMarkers] = useState<GlobeMarker[]>([]);
  const [focus, setFocus] = useState<GlobeFocus | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/state', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((state: unknown) => {
        if (isSnapshot(state)) setMarkers(markersFromState(state));
      })
      .catch(() => undefined); // The globe still renders without live markers.
    return () => controller.abort();
  }, []);

  // Scrolling past the top of the hero zooms to the affected area; scrolling back up returns to orbit.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => {
      setFocus(entry.boundingClientRect.top < 0 ? AFFECTED_AREA : null);
    });
    io.observe(sentinel);
    return () => io.disconnect();
  }, []);

  return (
    <section className="globe-hero" aria-labelledby="globe-hero-title">
      <div ref={sentinelRef} className="globe-hero-sentinel" aria-hidden="true" />
      <div className="globe-hero-copy">
        <h2 id="globe-hero-title">Monitoring weather conditions and vehicle locations, live</h2>
        <p>
          Flood zones (red) and relief warehouses (teal) from the running scenario. Scroll down to
          fly to the affected area.
        </p>
        <button type="button" onClick={() => setFocus(focus ? null : AFFECTED_AREA)}>
          {focus ? 'Back to global view' : 'Fly to the affected area'}
        </button>
        <p className="globe-hero-status" aria-live="polite">
          {focus ? `Showing ${focus.label}` : 'Showing the whole planet'}
        </p>
      </div>
      <div className="globe-hero-stage">
        <Globe markers={markers} focus={focus} />
      </div>
    </section>
  );
}
