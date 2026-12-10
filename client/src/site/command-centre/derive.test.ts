import { describe, expect, it } from 'vitest';
import { makeState } from '../../test/fixtures';
import { clock, kpis, projector, requestState, serviceChips } from './derive';

describe('command centre maths', () => {
  it('derives request progress from orders', () => {
    const state = makeState();
    expect(requestState(state, 'request-1')).toBe('delivered');
    expect(requestState(state, 'request-2')).toBe('waiting');
    const assigned = makeState({
      orders: [{ ...state.orders[0], requestId: 'request-2', stage: 'pickup' }],
    });
    expect(requestState(assigned, 'request-2')).toBe('assigned');
  });

  it('computes the headline numbers', () => {
    expect(kpis(makeState())).toEqual({
      peopleReached: 120,
      peopleWaiting: 30,
      delivered: 1,
      orders: 1,
      trucksMoving: 2,
      trucks: 2,
      hazards: 1,
      maxSeverity: 3,
      saferRoutes: 1,
      stormLevel: 1,
    });
  });

  it('projects north up and west left, keeping the aspect ratio', () => {
    const p = projector(
      [
        { lat: 0, lng: 0 },
        { lat: 1, lng: 2 },
      ],
      600,
      0,
    );
    expect(p.height).toBe(300);
    expect(p.x(0)).toBe(0);
    expect(p.x(2)).toBe(600);
    expect(p.y(1)).toBe(0);
    expect(p.y(0)).toBe(300);
  });

  it('labels service modes in plain words', () => {
    const chips = serviceChips({
      gemini: 'live',
      weather: 'live',
      routes: 'google-routes',
      store: 'firestore',
    });
    expect(chips.map((c) => c.value)).toEqual([
      'live',
      'Weather API live',
      'Routes API live',
      'Firestore',
    ]);
    expect(serviceChips(null).every((c) => c.value === '…')).toBe(true);
  });

  it('shows simulation time in Indian Standard Time', () => {
    expect(clock('2025-11-15T00:30:00Z')).toMatch(/06:00/);
    expect(clock('not a date')).toBe('');
  });
});
