import type { HazardZone, LatLng } from '../domain/types.js';
import { agentEvent } from './event.js';

export interface WeatherReading {
  zoneId: string;
  name: string;
  polygon: LatLng[];
  rainfallMmHr: number;
  alert: 'none' | 'watch' | 'warning' | 'severe';
}

// Scenario thresholds in mm/hr. An explicit alert sets a minimum severity.
const thresholds = [10, 20, 35, 50, 75];
const alertFloor = { none: 0, watch: 1, warning: 3, severe: 5 };

/** Convert rainfall readings and weather alerts into flood zones and report their severity. */
export function weatherSentinel(readings: readonly WeatherReading[], ts: string) {
  const hazards: HazardZone[] = [];
  for (const { zoneId, name, polygon, rainfallMmHr, alert } of readings) {
    const severity = Math.max(
      alertFloor[alert],
      thresholds.filter((mm) => rainfallMmHr >= mm).length,
    );
    if (severity > 0) {
      hazards.push({
        id: zoneId,
        name,
        polygon,
        severity,
        cause: `Monsoon rainfall ${rainfallMmHr} mm/hr (alert: ${alert})`,
        updatedAt: ts,
      });
    }
  }
  const events = [
    agentEvent(
      ts,
      'weatherSentinel',
      'readings',
      hazards.length ? 'warning' : 'info',
      `Weather Sentinel is monitoring weather conditions across ${readings.length} zones. ${hazards.length} flood zones active.`,
    ),
  ];
  return { hazards, events };
}
