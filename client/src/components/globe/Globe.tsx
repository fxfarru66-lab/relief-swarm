import { lazy, Suspense, useMemo } from 'react';
import { describeMarkers, supportsWebGL, type GlobeFocus, type GlobeMarker } from './markers';
import './globe.css';

// three.js is only fetched when a WebGL globe will actually render.
const EarthGlobe = lazy(() => import('./EarthGlobe'));

interface Props {
  markers: readonly GlobeMarker[];
  focus: GlobeFocus | null;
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
export function Globe({ markers, focus, className }: Props) {
  const webgl = useMemo(supportsWebGL, []);
  if (!webgl) return <GlobeFallback markers={markers} focus={focus} />;
  return (
    <Suspense fallback={<GlobeFallback markers={markers} focus={focus} />}>
      <EarthGlobe markers={markers} focus={focus} className={className} />
    </Suspense>
  );
}
