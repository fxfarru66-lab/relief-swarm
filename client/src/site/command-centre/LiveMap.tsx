/// <reference types="google.maps" />
import { APIProvider, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import type { SimulationState } from '../../api/types';
import { centroid } from '../../components/globe/markers';
import { requestState } from './derive';

const CENTER = { lat: 13.025, lng: 80.232 };
const ZOOM = 13;
const C = {
  hazard: '#ff3b30',
  route: '#0a84ff',
  warehouse: '#0a8f7a',
  waiting: '#ff9f0a',
  delivered: '#30a14e',
  truck: '#0d0d0d',
  blocked: '#ff3b30',
};

/** Everything drawn on the map, in one plain list both map engines consume. */
function shapes(state: SimulationState) {
  return {
    hazards: state.hazards.map((h) => ({
      id: h.id,
      path: h.polygon,
      title: `${h.name}: severity ${h.severity}/5`,
    })),
    routes: state.routes.map((r) => ({ id: r.id, path: r.path })),
    points: [
      ...state.suppliers.map((s) => ({
        id: s.id,
        at: s.location,
        color: C.warehouse,
        r: 8,
        title: `Warehouse: ${s.name}`,
      })),
      ...state.requests.map((q) => {
        const done = requestState(state, q.id) === 'delivered';
        return {
          id: q.id,
          at: q.location,
          color: done ? C.delivered : C.waiting,
          r: 6,
          title: `${q.peopleAffected} people — ${done ? 'delivered' : 'waiting'}`,
        };
      }),
      ...state.vehicles.map((v) => ({
        id: v.id,
        at: v.position,
        color: v.status === 'blocked' ? C.blocked : C.truck,
        r: 7,
        title: `${v.label}: ${v.status}`,
      })),
    ],
  };
}

/** Plain-language summary: the text alternative for both map engines. */
export function describeMap(state: SimulationState) {
  const blocked = state.vehicles.filter((v) => v.status === 'blocked').length;
  return `${state.hazards.length} hazard zones, ${state.vehicles.length} trucks (${blocked} blocked), ${state.suppliers.length} warehouses, ${state.requests.length} relief requests and ${state.routes.length} safe routes around Guindy, Saidapet and Adyar.`;
}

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

function OpenStreetMap({ state }: { state: SimulationState }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<{ map: L.Map; layer: L.LayerGroup } | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const map = L.map(box.current, { center: CENTER, zoom: ZOOM + 1, scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    mapRef.current = { map, layer: L.layerGroup().addTo(map) };
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    m.layer.clearLayers();
    const s = shapes(state);
    s.hazards.forEach((h) =>
      L.polygon(h.path, { color: C.hazard, weight: 2, fillOpacity: 0.3 })
        .bindTooltip(h.title)
        .addTo(m.layer),
    );
    s.routes.forEach((r) =>
      L.polyline(r.path, { color: C.route, weight: 4, opacity: 0.85 }).addTo(m.layer),
    );
    s.points.forEach((p) =>
      L.circleMarker(p.at, {
        radius: p.r,
        color: '#fff',
        weight: 2,
        fillColor: p.color,
        fillOpacity: 1,
      })
        .bindTooltip(p.title)
        .addTo(m.layer),
    );
  }, [state]);

  return (
    <div className="cc-map-tilt">
      <div ref={box} className="cc-map-canvas" />
    </div>
  );
}

/**
 * Real street map of the scenario: Google Maps when a browser key is
 * configured, OpenStreetMap (Leaflet) otherwise. Same layers either way.
 */
export default function LiveMap({ state }: { state: SimulationState }) {
  const [key, setKey] = useState<string | null | undefined>(undefined);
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
      </figcaption>
      <div
        className="cc-map-frame"
        role="img"
        aria-label={`Street map of south-west Chennai. ${describeMap(state)}`}
      >
        {/* Without a key the street map is tilted in CSS for the same 2.5D view. */}
        {key === undefined ? null : key ? (
          <APIProvider apiKey={key}>
            <GoogleMap
              className="cc-map-canvas"
              defaultCenter={center}
              defaultZoom={ZOOM + 1}
              // Google's demo vector style: needed for a real tilted (2.5D) camera.
              mapId="DEMO_MAP_ID"
              defaultTilt={50}
              defaultHeading={-20}
              gestureHandling="cooperative"
              disableDefaultUI
              zoomControl
            >
              <GoogleOverlays state={state} />
            </GoogleMap>
          </APIProvider>
        ) : (
          <OpenStreetMap state={state} />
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
