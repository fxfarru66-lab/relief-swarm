import { lazy, Suspense, useEffect, useMemo } from 'react';
import { describeMarkers, supportsWebGL, type GlobeFocus, type GlobeMarker } from './markers';
import './globe.css';

// three.js is only fetched when a WebGL globe will actually render.
const loadEarth = () => import('./EarthGlobe');
const EarthGlobe = lazy(loadEarth);

interface Props {
  markers: readonly GlobeMarker[];
  focus: GlobeFocus | null;
  home?: { lat: number; lng: number } | null;
  className?: string;
}

function GlobeFallback({ markers, focus }: Pick<Props, 'markers' | 'focus'>) {
  return (
    <div className="globe-fallback" role="img" aria-label={`Globe. ${describeMarkers(markers)}`}>
      <p>
        {focus ? `Focused on ${focus.label}` : 'Watching disasters worldwide'}
        <br />
        {describeMarkers(markers)}
      </p>
    </div>
  );
}

/** Photographic WebGL Earth when available, an accessible static stand-in otherwise. */
export function Globe({ markers, focus, home, className }: Props) {
  const webgl = useMemo(supportsWebGL, []);
  // Fetch the globe while the visitor is still reading the hero, not when it scrolls in.
  useEffect(() => {
    if (webgl) void loadEarth();
  }, [webgl]);
  if (!webgl) return <GlobeFallback markers={markers} focus={focus} />;
  return (
    <Suspense fallback={<div className="earth-globe" role="img" aria-label="Loading the globe" />}>
      <EarthGlobe markers={markers} focus={focus} home={home} className={className} />
    </Suspense>
  );
}
