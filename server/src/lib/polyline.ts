import type { LatLng } from '../domain/types.js';

// Google encoded polylines store signed coordinate deltas in 5-bit groups at E5 precision.
/** Decode a Google encoded polyline into points. */
export function decodePolyline(encoded: string): LatLng[] {
  let cursor = 0,
    lat = 0,
    lng = 0;
  function delta() {
    let value = 0;
    for (let shift = 0; shift <= 25 && cursor < encoded.length; shift += 5) {
      const digit = encoded.charCodeAt(cursor++) - 63;
      if (digit < 0 || digit > 63) break;
      value += (digit & 31) * 2 ** shift;
      if (digit < 32) return value % 2 ? -(value + 1) / 2 : value / 2;
    }
    throw new Error('Invalid encoded polyline');
  }
  const points: LatLng[] = [];
  while (cursor < encoded.length) {
    lat += delta();
    lng += delta();
    if (Math.abs(lat) > 9000000 || Math.abs(lng) > 18000000)
      throw new Error('Polyline coordinate out of range');
    points.push({ lat: lat / 100000, lng: lng / 100000 });
  }
  return points;
}
