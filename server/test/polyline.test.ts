import { expect, it } from 'vitest';
import { decodePolyline } from '../src/lib/polyline.js';

it('decodes the three E5 points of the Google example', () => {
  expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
    { lat: 38.5, lng: -120.2 },
    { lat: 40.7, lng: -120.95 },
    { lat: 43.252, lng: -126.453 },
  ]);
});
it.each(['_', '?', '!!', '~~~~~~~~?'])('rejects malformed or truncated polyline %s', (encoded) => {
  expect(() => decodePolyline(encoded)).toThrow();
});
