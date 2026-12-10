/** Alert levels used by GDACS, lowest to highest. */
export type Alert = 'Green' | 'Orange' | 'Red';

/** A point of interest pinned to the globe. */
export interface GlobeMarker {
  id: string;
  lat: number;
  lng: number;
  /** `disaster`: a real event from GDACS. `scenario`/`warehouse`: the simulated Chennai response. */
  kind: 'disaster' | 'scenario' | 'warehouse';
  label: string;
  alert?: Alert;
  /** 1–5 for scenario hazards; scales the marker. */
  severity?: number;
}

export interface GlobeFocus {
  lat: number;
  lng: number;
  /** Spoken description of the place, used for the accessible label. */
  label: string;
}

interface LatLng {
  lat: number;
  lng: number;
}

/** Live disaster as served by `/api/disasters`. */
export interface Disaster extends LatLng {
  id: string;
  type: string;
  kind: string;
  name: string;
  alert: Alert;
  from: string;
  to: string;
  report?: string;
}

export const SCENARIO_AREA: GlobeFocus = {
  lat: 13.05,
  lng: 80.24,
  label: 'Chennai, India — simulated cyclone and flood response',
};

/** Average of a polygon's vertices — close enough to pin a hazard zone a few km wide. */
export function centroid(polygon: readonly LatLng[]): LatLng {
  if (!polygon.length) throw new Error('Polygon has no points');
  const sum = polygon.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), {
    lat: 0,
    lng: 0,
  });
  return { lat: sum.lat / polygon.length, lng: sum.lng / polygon.length };
}

/** Real disasters → globe markers. */
export function markersFromDisasters(events: readonly Disaster[]): GlobeMarker[] {
  return events.map((e) => ({
    id: e.id,
    lat: e.lat,
    lng: e.lng,
    kind: 'disaster',
    label: `${e.kind}: ${e.name}`,
    alert: e.alert,
  }));
}

/** The simulated scenario's hazards and warehouses → globe markers. */
export function markersFromState(state: {
  hazards: readonly { id: string; name: string; polygon: readonly LatLng[]; severity: number }[];
  suppliers: readonly { id: string; name: string; location: LatLng }[];
}): GlobeMarker[] {
  return [
    ...state.hazards.map((h) => ({
      id: h.id,
      ...centroid(h.polygon),
      kind: 'scenario' as const,
      label: h.name,
      severity: h.severity,
    })),
    ...state.suppliers.map((s) => ({
      id: s.id,
      ...s.location,
      kind: 'warehouse' as const,
      label: s.name,
    })),
  ];
}

const ALERT_COLOR: Record<Alert, string> = { Red: '#ff3b30', Orange: '#ff9f0a', Green: '#30d158' };

export function markerColor(marker: GlobeMarker): string {
  if (marker.kind === 'warehouse') return '#64d2ff';
  if (marker.kind === 'scenario') return '#ff3b30';
  return ALERT_COLOR[marker.alert ?? 'Green'];
}

/** Marker radius in globe units (globe radius is 100). Worse events draw larger. */
export function markerRadius(marker: GlobeMarker): number {
  if (marker.kind === 'warehouse') return 0.5;
  if (marker.kind === 'scenario') return 0.5 + 0.15 * (marker.severity ?? 1);
  return { Green: 1, Orange: 1.4, Red: 1.8 }[marker.alert ?? 'Green'];
}

/** Plain-language summary of the markers, for screen readers. */
export function describeMarkers(markers: readonly GlobeMarker[]): string {
  const live = markers.filter((m) => m.kind === 'disaster');
  const serious = live.filter((m) => m.alert !== 'Green').length;
  const zones = markers.filter((m) => m.kind === 'scenario').length;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return `${plural(live.length, 'live disaster')} worldwide (${serious} orange or red alert), plus ${plural(zones, 'hazard zone')} in the Chennai scenario`;
}

/**
 * Latitude/longitude → point on a sphere of `radius`, matching three.js
 * SphereGeometry UVs so equirectangular Earth textures line up.
 */
export function toVector(lat: number, lng: number, radius: number): [number, number, number] {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}

export function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
