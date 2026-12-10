import type { FeatureCollection } from 'geojson';
import { MapLibreMap, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
// MapLibre finds its worker next to its own script; once bundled it must be told where it went.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { SimulationState } from '../../api/types';
import { C, CENTER, shapes } from './mapData';

setWorkerUrl(workerUrl);

/** Open vector tiles with 3D building heights; free and keyless (openfreemap.org). */
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
/** Metres of red column per severity level, so hazards rise clear of the buildings. */
const METRES_PER_SEVERITY = 45;

const ring = (path: { lat: number; lng: number }[]) => {
  const coords = path.map((p) => [p.lng, p.lat]);
  return [...coords, coords[0]];
};

/** The scenario as one GeoJSON collection; `layer` picks the drawing style. */
export function toGeoJson(state: SimulationState): FeatureCollection {
  const s = shapes(state);
  return {
    type: 'FeatureCollection',
    features: [
      ...s.hazards.map((h, i) => ({
        type: 'Feature' as const,
        properties: {
          layer: 'hazard',
          severity: state.hazards[i]?.severity ?? 1,
          title: h.title,
        },
        geometry: { type: 'Polygon' as const, coordinates: [ring(h.path)] },
      })),
      ...s.routes.map((r) => ({
        type: 'Feature' as const,
        properties: { layer: 'route' },
        geometry: {
          type: 'LineString' as const,
          coordinates: r.path.map((p) => [p.lng, p.lat]),
        },
      })),
      ...s.points.map((p) => ({
        type: 'Feature' as const,
        properties: { layer: 'point', color: p.color, r: p.r, title: p.title },
        geometry: { type: 'Point' as const, coordinates: [p.at.lng, p.at.lat] },
      })),
    ],
  };
}

/** MapLibre 3D map: pitched camera, extruded buildings, hazards as red columns. */
export default function Map3D({ state }: { state: SimulationState }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    if (!box.current) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const map = new MapLibreMap({
      container: box.current,
      style: STYLE,
      center: [CENTER.lng, CENTER.lat],
      zoom: 14.2,
      pitch: 62,
      bearing: -28,
      maxPitch: 75,
      // Wheel and one-finger drags keep scrolling the page; Ctrl/two fingers move the map.
      cooperativeGestures: true,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');

    map.on('load', () => {
      if (map.getLayer('building-3d')) {
        map.setPaintProperty('building-3d', 'fill-extrusion-color', '#f4ebe4');
        map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.92);
      }
      map.addSource('relief', { type: 'geojson', data: toGeoJson(latest.current) });
      map.addLayer({
        id: 'relief-hazards',
        type: 'fill-extrusion',
        source: 'relief',
        filter: ['==', ['get', 'layer'], 'hazard'],
        paint: {
          'fill-extrusion-color': C.hazard,
          'fill-extrusion-opacity': 0.5,
          'fill-extrusion-height': ['*', ['get', 'severity'], METRES_PER_SEVERITY],
          'fill-extrusion-base': 0,
        },
      });
      map.addLayer({
        id: 'relief-routes',
        type: 'line',
        source: 'relief',
        filter: ['==', ['get', 'layer'], 'route'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': C.route, 'line-width': 5, 'line-opacity': 0.9 },
      });
      map.addLayer({
        id: 'relief-points',
        type: 'circle',
        source: 'relief',
        filter: ['==', ['get', 'layer'], 'point'],
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['get', 'r'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });
      // A slow quarter turn shows the buildings and hazard columns in depth.
      if (!still) map.easeTo({ bearing: 18, duration: 14000, easing: (t: number) => t });
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource('relief') as GeoJSONSource | undefined;
    source?.setData(toGeoJson(state));
  }, [state]);

  return <div ref={box} className="cc-map-canvas" />;
}
