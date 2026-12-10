import { expect, it } from 'vitest';
import { weatherSentinel, type WeatherReading } from '../src/agents/weatherSentinel.js';
import { flood, ts } from './fixtures.js';

const reading: WeatherReading = {
  zoneId: 'river',
  name: 'River flood',
  polygon: flood().polygon,
  alert: 'none',
  rainfallMmHr: 0,
};
it('activates each inclusive rainfall threshold at its exact boundary', () => {
  const rain = [9, 10, 19, 20, 34, 35, 49, 50, 74, 75];
  const levels = rain.map(
    (rainfallMmHr) => weatherSentinel([{ ...reading, rainfallMmHr }], ts).hazards[0]?.severity ?? 0,
  );
  expect(levels).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
});
it('uses the larger of the alert floor and rainfall severity for each zone', () => {
  const { hazards, events } = weatherSentinel(
    [
      { ...reading, alert: 'warning' },
      { ...reading, zoneId: 'port', alert: 'watch', rainfallMmHr: 80 },
    ],
    ts,
  );
  expect(hazards.map((h) => [h.id, h.severity, h.updatedAt])).toEqual([
    ['river', 3, ts],
    ['port', 5, ts],
  ]);
  expect(events[0].message).toContain('monitoring weather conditions');
});
