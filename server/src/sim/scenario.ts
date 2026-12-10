import type { WeatherReading } from '../agents/weatherSentinel.js';
import type { LatLng, ReliefRequest, RoadGraph, Supplier, Vehicle } from '../domain/types.js';
import { createRng } from '../lib/rng.js';

export const tickMinutes = 3;
const startTime = Date.parse('2025-11-15T00:30:00Z');

export function simulationTime(tick: number) {
  return new Date(startTime + tick * tickMinutes * 60_000).toISOString();
}

export function createScenario(seed: number) {
  const random = createRng(seed);
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  // A schematic Chennai road network, with junctions about 1.5 km apart.
  const columns = 6;
  const rows = 5;
  const nodes = Array.from({ length: columns * rows }, (_, index) => ({
    lat: (12990 + Math.floor(index / columns) * 14) / 1000,
    lng: (80192 + (index % columns) * 14) / 1000,
  }));
  const at = (x: number, y: number) => nodes[y * columns + x];
  const edges: RoadGraph['edges'] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      if (x + 1 < columns) edges.push([at(x, y), at(x + 1, y)]);
      if (y + 1 < rows) edges.push([at(x, y), at(x, y + 1)]);
    }
  }

  const suppliers: Supplier[] = [
    { name: 'Guindy medical depot', location: at(2, 2) },
    { name: 'Alandur relief warehouse', location: at(0, 0) },
    { name: 'Ekkatuthangal supply centre', location: at(0, 3) },
    { name: 'Ashok Nagar stores', location: at(1, 4) },
  ].map((site, i) => ({
    ...site,
    id: `supplier-${i + 1}`,
    inventory: {
      water: between(3000, 5500),
      food: between(1750, 3500),
      medical: between(875, 1625),
      blankets: between(1000, 1875),
      fuel: between(750, 1500),
    },
  }));
  const vehicles: Vehicle[] = [0, 1, 2, 3, 1, 2].map((depot, i) => ({
    id: `vehicle-${i + 1}`,
    label: `Relief truck ${i + 1}`,
    position: suppliers[depot].location,
    status: 'idle',
    loadKg: 0,
    capacityKg: between(2000, 8000),
  }));
  const requests: ReliefRequest[] = [
    at(5, 2),
    at(2, 0),
    at(5, 4),
    at(4, 1),
    at(2, 3),
    at(3, 4),
    at(1, 1),
    at(5, 0),
  ].map((location, i) => ({
    id: `request-${i + 1}`,
    location,
    items:
      i === 0
        ? [
            { item: 'medical', qty: 500 },
            { item: 'water', qty: 500 },
          ]
        : [
            { item: 'water', qty: between(250, 625) },
            { item: (['food', 'blankets', 'fuel'] as const)[i % 3], qty: between(100, 300) },
          ],
    peopleAffected: i === 0 ? 240 : between(20, 95),
    createdAt: new Date(startTime - between(3, 55) * 60_000).toISOString(),
  }));

  const zones = [
    {
      zoneId: 'north-canal',
      name: 'North Canal flood',
      west: at(3, 4),
      east: at(4, 4),
      rain: [14, 17, 22, 16, 12, 10],
    },
    {
      zoneId: 'adyar-crossing',
      name: 'Adyar Crossing flood',
      west: at(3, 2),
      east: at(4, 2),
      rain: [3, 4, 5, 7, 6, 4],
    },
    {
      zoneId: 'southern-drain',
      name: 'Southern Drain flood',
      west: at(2, 0),
      east: at(3, 0),
      rain: [2, 4, 6, 12, 10, 5],
    },
  ].map(({ zoneId, name, west, east, rain }) => {
    const lng = (west.lng + east.lng) / 2;
    const polygon: LatLng[] = [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ].map(([y, x]) => ({ lat: west.lat + y * 0.002, lng: lng + x * 0.0015 }));
    return { zoneId, name, polygon, rain };
  });
  const weatherTimeline: WeatherReading[][] = zones[0].rain.map((_, i) =>
    zones.map(({ zoneId, name, polygon, rain }) => ({
      zoneId,
      name,
      polygon,
      rainfallMmHr: rain[i] + between(0, 2),
      alert: 'none',
    })),
  );
  return { roadGraph: { nodes, edges }, suppliers, vehicles, requests, weatherTimeline };
}

export function readingsAt(timeline: WeatherReading[][], tick: number, stormLevel: number) {
  return withStormLevel(timeline[tick % timeline.length], stormLevel);
}

export function withStormLevel(readings: WeatherReading[], stormLevel: number) {
  return readings.map((reading) => ({
    ...reading,
    rainfallMmHr: reading.rainfallMmHr + stormLevel * 25,
  }));
}
