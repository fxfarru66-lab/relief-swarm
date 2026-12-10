/** A point of interest pinned to the globe. */
export interface GlobeMarker {
  id: string;
  lat: number;
  lng: number;
  kind: 'hazard' | 'warehouse';
  /** 1–5 for hazards; scales the marker. */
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

/** Average of a polygon's vertices — close enough to pin a flood zone a few km wide. */
export function centroid(polygon: readonly LatLng[]): LatLng {
  if (!polygon.length) throw new Error('Polygon has no points');
  const sum = polygon.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), {
    lat: 0,
    lng: 0,
  });
  return { lat: sum.lat / polygon.length, lng: sum.lng / polygon.length };
}

/** Build globe markers from the simulation snapshot's hazards and suppliers. */
export function markersFromState(state: {
  hazards: readonly { id: string; polygon: readonly LatLng[]; severity: number }[];
  suppliers: readonly { id: string; location: LatLng }[];
}): GlobeMarker[] {
  return [
    ...state.hazards.map((h) => ({
      id: h.id,
      ...centroid(h.polygon),
      kind: 'hazard' as const,
      severity: h.severity,
    })),
    ...state.suppliers.map((s) => ({ id: s.id, ...s.location, kind: 'warehouse' as const })),
  ];
}

/** Marker radius in globe units (globe radius is 100). Hazards grow with severity. */
export function markerRadius(marker: GlobeMarker): number {
  return marker.kind === 'hazard' ? 0.6 + 0.25 * (marker.severity ?? 1) : 0.55;
}

/** Plain-language summary of the markers, for screen readers. */
export function describeMarkers(markers: readonly GlobeMarker[]): string {
  const hazards = markers.filter((m) => m.kind === 'hazard').length;
  const warehouses = markers.length - hazards;
  return `${hazards} active flood zone${hazards === 1 ? '' : 's'} and ${warehouses} relief warehouse${warehouses === 1 ? '' : 's'} marked`;
}

/** True when the browser can create a WebGL context (false in jsdom and some locked-down browsers). */
export function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** The affected area of the seeded scenario. */
export const AFFECTED_AREA: GlobeFocus = {
  lat: 13.05,
  lng: 80.24,
  label: 'Chennai, India — flood-affected area',
};
