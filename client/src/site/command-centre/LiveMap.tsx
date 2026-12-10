/// <reference types="google.maps" />
import { APIProvider, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import type { ServiceStatus, SimulationState } from '../../api/types';
import { centroid, supportsWebGL } from '../../components/globe/markers';
import { C, CENTER, describeMap, shapes, ZOOM } from './mapData';

// MapLibre (about 250 KB) is only fetched where WebGL can draw it.
const Map3D = lazy(() => import('./Map3D'));

function GoogleOverlays({ state }: { state: SimulationState }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const s = shapes(state);
    const drawn: { setMap(m: google.maps.Map | null): void }[] = [
      ...s.hazards.map(
        (h) =>
          new google.maps.Polygon({
            map,
            paths: h.path,
            strokeColor: C.hazard,
            strokeWeight: 2,
            fillColor: C.hazard,
            fillOpacity: 0.3,
          }),
      ),
      ...s.routes.map(
        (r) =>
          new google.maps.Polyline({
            map,
            path: r.path,
            strokeColor: C.route,
            strokeWeight: 4,
            strokeOpacity: 0.85,
          }),
      ),
      ...s.points.map(
        (p) =>
          new google.maps.Marker({
            map,
            position: p.at,
            title: p.title,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: p.r,
              fillColor: p.color,
              fillOpacity: 1,
              strokeColor: '#ffffff',
              strokeWeight: 2,
            },
          }),
      ),
    ];
    return () => drawn.forEach((o) => o.setMap(null));
  }, [map, state]);
  return null;
}

/**
 * 3D street map of the scenario: Google's vector map (tilted, with 3D
 * buildings) when a browser key is configured, otherwise MapLibre on
 * OpenFreeMap's open vector tiles with extruded buildings. Hazard zones rise
 * out of the streets as red columns, taller the more severe they are.
 */
export default function LiveMap({
  state,
  rainfall,
}: {
  state: SimulationState;
  rainfall?: ServiceStatus['rainfall'];
}) {
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const webgl = useMemo(supportsWebGL, []);
  useEffect(() => {
    const controller = new AbortController();
    api
      .config(controller.signal)
      .then((c) => setKey(c.mapsKey))
      .catch(() => setKey(null));
    return () => controller.abort();
  }, []);

  const first = state.hazards[0];
  const center = first ? centroid(first.polygon) : CENTER;

  return (
    <figure className="cc-panel cc-map" aria-labelledby="map-title">
      <figcaption>
        <h3 id="map-title">Live map</h3>
        <p>{describeMap(state)}</p>
        {rainfall && (
          <p>
            Peak rainfall is {rainfall.peakMmHr.toLocaleString('en-IN')} mm/hr across reporting
            zones
            {' · '}
            {rainfall.source === 'Open-Meteo' ? (
              <a href="https://open-meteo.com/">Open-Meteo</a>
            ) : (
              rainfall.source
            )}
          </p>
        )}
      </figcaption>
      <div
        className="cc-map-frame"
        // A region, not an image: the map holds its own zoom and compass controls.
        role="region"
        aria-label={`3D street map of south-west Chennai. ${describeMap(state)}`}
      >
        {key === undefined ? null : key ? (
          <APIProvider apiKey={key}>
            <GoogleMap
              className="cc-map-canvas"
              defaultCenter={center}
              defaultZoom={ZOOM + 3}
              // Google's demo vector style: needed for tilt and 3D buildings.
              mapId="DEMO_MAP_ID"
              defaultTilt={67.5}
              defaultHeading={-25}
              gestureHandling="cooperative"
              disableDefaultUI
              zoomControl
            >
              <GoogleOverlays state={state} />
            </GoogleMap>
          </APIProvider>
        ) : webgl ? (
          <Suspense fallback={null}>
            <Map3D state={state} />
          </Suspense>
        ) : (
          <p className="cc-map-static">{describeMap(state)}</p>
        )}
      </div>
      <ul className="cc-legend" aria-label="Map legend">
        <li style={{ ['--dot' as string]: C.hazard }}>Hazard zone</li>
        <li style={{ ['--dot' as string]: C.route }}>Safe route</li>
        <li style={{ ['--dot' as string]: C.truck }}>Truck</li>
        <li style={{ ['--dot' as string]: C.blocked }}>Truck blocked</li>
        <li style={{ ['--dot' as string]: C.warehouse }}>Warehouse</li>
        <li style={{ ['--dot' as string]: C.waiting }}>People waiting</li>
        <li style={{ ['--dot' as string]: C.delivered }}>Relief delivered</li>
      </ul>
    </figure>
  );
}
