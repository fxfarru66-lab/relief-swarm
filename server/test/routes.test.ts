import { expect, it, vi } from 'vitest';
import { createRoutesProvider, serviceRoutePlanner } from '../src/services/routes.js';
import { dispatchState, east, flood, northeast, northwest, west } from './fixtures.js';

const unsafe = {
  distanceMeters: 2200,
  duration: '300s',
  polyline: { encodedPolyline: '_ajnA_aohN?_|B' },
};
const safe = {
  distanceMeters: 4600,
  duration: '420s',
  polyline: { encodedPolyline: '_ajnA_aohNo}@??_|Bn}@?' },
};

it('decodes Google alternatives, rejects the flooded road and names the avoided hazard', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ routes: [unsafe, safe] }));
  const planner = serviceRoutePlanner(
    dispatchState({ hazards: [flood()] }),
    createRoutesProvider('mock', fetcher),
  );
  const { route, events } = await planner(west, east, 'trip');
  expect(route).toMatchObject({
    source: 'google-routes',
    path: [west, northwest, northeast, east],
    distanceKm: 4.6,
    etaMin: 7,
    avoidedHazardIds: ['canal'],
  });
  expect(events[0].message).toContain('4.6 km avoiding North Canal flood (severity 1)');
  expect(fetcher.mock.calls[0][0]).toBe(
    'https://routes.googleapis.com/directions/v2:computeRoutes',
  );
  const init = fetcher.mock.calls[0][1]!;
  expect(init).toMatchObject({
    method: 'POST',
    headers: {
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
      'X-Goog-Api-Key': 'mock',
    },
  });
  expect(JSON.parse(String(init.body))).toMatchObject({
    computeAlternativeRoutes: true,
    origin: { location: { latLng: { latitude: west.lat, longitude: west.lng } } },
  });
  expect((await planner(west, east, 'next')).route?.id).toBe('next');
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('uses A* if Google has no safe alternative, fails or has no key', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ routes: [unsafe] }))
    .mockRejectedValueOnce(new Error('offline'));
  const state = dispatchState({ hazards: [flood()] });
  for (const key of ['mock', 'mock', undefined]) {
    const result = await serviceRoutePlanner(state, createRoutesProvider(key, fetcher))(
      west,
      east,
      'trip',
    );
    expect(result.route).toMatchObject({
      source: 'graph',
      path: [west, northwest, northeast, east],
      avoidedHazardIds: ['canal'],
    });
  }
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('reuses a recent Google answer for the same leg instead of calling Routes again', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ routes: [safe] }));
  const provider = createRoutesProvider('mock', fetcher);
  const first = await provider.computeAlternatives(west, east);
  expect(await provider.computeAlternatives(west, east)).toEqual(first);
  expect(fetcher).toHaveBeenCalledTimes(1);
  await provider.computeAlternatives(east, west);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
