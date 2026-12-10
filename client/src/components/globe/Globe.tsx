import { lazy, Suspense, useMemo } from 'react';
import { describeMarkers, supportsWebGL, type GlobeFocus, type GlobeMarker } from './markers';
import './DotGlobe.css';

// three.js (~150 KB gzip) is only fetched when a WebGL globe will actually render.
const DotGlobe = lazy(() => import('./DotGlobe'));

interface Props {
  markers: readonly GlobeMarker[];
  focus: GlobeFocus | null;
  className?: string;
}

function GlobeFallback({ markers, focus }: Pick<Props, 'markers' | 'focus'>) {
  return (
    <div
      className="globe-fallback"
      role="img"
      aria-label={`Map of the affected area. ${describeMarkers(markers)}`}
    >
      <p>
        {focus ? `Focused on ${focus.label}` : 'Monitoring the affected region'}
        <br />
        {describeMarkers(markers)}
      </p>
    </div>
  );
}

/** The hero globe: WebGL Earth when available, an accessible static stand-in otherwise. */
export function Globe({ markers, focus, className }: Props) {
  const webgl = useMemo(supportsWebGL, []);
  if (!webgl) return <GlobeFallback markers={markers} focus={focus} />;
  return (
    <Suspense fallback={<GlobeFallback markers={markers} focus={focus} />}>
      <DotGlobe markers={markers} focus={focus} className={className} />
    </Suspense>
  );
}
