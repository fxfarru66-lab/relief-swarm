import type { HazardZone, LatLng } from '../domain/types.js';

const radians = Math.PI / 180;
const earthRadiusKm = 6371.0088;
const epsilon = 1e-12;

/** Great-circle distance in kilometres between two points. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const h =
    Math.sin(((b.lat - a.lat) * radians) / 2) ** 2 +
    Math.cos(a.lat * radians) *
      Math.cos(b.lat * radians) *
      Math.sin(((b.lng - a.lng) * radians) / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(Math.min(1, h)));
}

function cross(a: LatLng, b: LatLng, p: LatLng) {
  return (b.lng - a.lng) * (p.lat - a.lat) - (b.lat - a.lat) * (p.lng - a.lng);
}

function onSegment(a: LatLng, b: LatLng, p: LatLng) {
  return (
    Math.abs(cross(a, b, p)) <= epsilon &&
    p.lng >= Math.min(a.lng, b.lng) - epsilon &&
    p.lng <= Math.max(a.lng, b.lng) + epsilon &&
    p.lat >= Math.min(a.lat, b.lat) - epsilon &&
    p.lat <= Math.max(a.lat, b.lat) + epsilon
  );
}

// Boundary points count as flooded. Rings may be open or explicitly closed.
/** Ray-casting test: is the point inside the polygon? */
export function pointInPolygon(p: LatLng, polygon: readonly LatLng[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j],
      b = polygon[i];
    if (onSegment(a, b, p)) return true;
    if (
      a.lat > p.lat !== b.lat > p.lat &&
      p.lng < a.lng + ((p.lat - a.lat) * (b.lng - a.lng)) / (b.lat - a.lat)
    )
      inside = !inside;
  }
  return inside;
}

function intersects(a: LatLng, b: LatLng, c: LatLng, d: LatLng) {
  return (
    onSegment(a, b, c) ||
    onSegment(a, b, d) ||
    onSegment(c, d, a) ||
    onSegment(c, d, b) ||
    (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0)
  );
}

/** Does the straight segment enter or cross the polygon? */
export function segmentIntersectsPolygon(
  a: LatLng,
  b: LatLng,
  polygon: readonly LatLng[],
): boolean {
  return (
    polygon.length >= 3 &&
    (pointInPolygon(a, polygon) ||
      pointInPolygon(b, polygon) ||
      polygon.some((c, i) => intersects(a, b, c, polygon[(i + 1) % polygon.length])))
  );
}

// Local tangent-plane projection for short road segments and flood boundaries.
function pointSegmentKm(p: LatLng, a: LatLng, b: LatLng) {
  const scale = earthRadiusKm * radians;
  const east = scale * Math.cos(p.lat * radians);
  const x = (a.lng - p.lng) * east,
    y = (a.lat - p.lat) * scale;
  const dx = (b.lng - a.lng) * east,
    dy = (b.lat - a.lat) * scale;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.max(0, Math.min(1, -(x * dx + y * dy) / length2)) : 0;
  return Math.hypot(x + t * dx, y + t * dy);
}

export function pathIntersectsAnyHazard(
  path: readonly LatLng[],
  hazards: readonly HazardZone[],
  clearanceKmPerLevel = 0,
): string[] {
  return hazards
    .filter(({ polygon, severity }) =>
      path.some((b, i) => {
        const a = path[Math.max(0, i - 1)];
        if (segmentIntersectsPolygon(a, b, polygon)) return true;
        const buffer = severity * clearanceKmPerLevel;
        return (
          buffer > 0 &&
          polygon.some((c, j) => {
            const d = polygon[(j + 1) % polygon.length];
            return (
              Math.min(
                pointSegmentKm(c, a, b),
                pointSegmentKm(d, a, b),
                pointSegmentKm(a, c, d),
                pointSegmentKm(b, c, d),
              ) <= buffer
            );
          })
        );
      }),
    )
    .map(({ id }) => id);
}

export function pathLengthKm(path: readonly LatLng[]): number {
  return path.slice(1).reduce((sum, p, i) => sum + haversineKm(path[i], p), 0);
}

export function samePosition(a: LatLng, b: LatLng) {
  return a.lat === b.lat && a.lng === b.lng;
}

export const roadClearanceKmPerLevel = 0.08;
