import { render, within } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { makeState } from '../../test/fixtures';
import { DispatchBoard } from './DispatchBoard';
import { dispatchRows, mapsDirectionsUrl } from './derive';
import { describeMap } from './mapData';

describe('dispatchRows', () => {
  it('returns the eight newest active orders with complete references', () => {
    const state = makeState();
    const pickup = { ...state.orders[0], stage: 'pickup' as const };
    state.orders = [
      ...Array.from({ length: 10 }, (_, i) => ({ ...pickup, id: `order-${i + 1}` })),
      { ...pickup, id: 'missing-truck', vehicleId: 'absent' },
      { ...pickup, id: 'missing-warehouse', supplierId: 'absent' },
      { ...pickup, id: 'missing-destination', requestId: 'absent' },
      { ...pickup, id: 'completed', stage: 'delivered' },
    ];

    expect(dispatchRows(state).map((row) => row.id)).toEqual([
      'order-10',
      'order-9',
      'order-8',
      'order-7',
      'order-6',
      'order-5',
      'order-4',
      'order-3',
    ]);
  });

  it.each([
    [[], '3.3 km · 10 min'],
    [['flood'], '3.3 km · 10 min · avoids 1 hazard'],
    [['flood', 'landslide'], '3.3 km · 10 min · avoids 2 hazards'],
  ] as const)('formats a pickup route avoiding %j', (hazards, expectedRoute) => {
    const state = makeState();
    state.orders[0].stage = 'pickup';
    state.requests[0].note = 'School shelter';
    state.routes[0] = {
      ...state.routes[0],
      distanceKm: 3.26,
      etaMin: 9.6,
      avoidedHazardIds: [...hazards],
    };

    expect(dispatchRows(state)).toEqual([
      {
        id: 'order-1',
        truck: 'Relief truck 1',
        from: 'Guindy medical depot',
        to: '120 people · School shelter',
        load: '40 kg',
        route: expectedRoute,
        status: 'Collecting supplies',
        directionsUrl: mapsDirectionsUrl(state.suppliers[0].location, state.requests[0].location),
      },
    ]);
  });

  it('shows deliveries with no route or destination note', () => {
    const state = makeState();
    state.orders[0] = {
      ...state.orders[0],
      stage: 'delivery',
      vehicleId: 'vehicle-2',
      requestId: 'request-2',
    };

    expect(dispatchRows(state)[0]).toMatchObject({
      truck: 'Relief truck 2',
      to: '30 people',
      route: '—',
      status: 'On the way',
    });
  });
});

describe('mapsDirectionsUrl', () => {
  it('encodes driving directions from the warehouse to the destination', () => {
    expect(mapsDirectionsUrl({ lat: -12.5, lng: 80.21 }, { lat: 0, lng: -70 })).toBe(
      'https://www.google.com/maps/dir/?api=1&origin=-12.5%2C80.21&destination=0%2C-70&travelmode=driving',
    );
  });
});

describe('DispatchBoard', () => {
  it('replaces the empty state with a labelled, keyboard-scrollable table on dispatch', () => {
    const state = makeState();
    const board = render(createElement(DispatchBoard, { state }));
    expect(board.queryByRole('table')).toBeNull();
    expect(
      board.getByText(
        'No trucks are out right now. New orders appear here as the agents dispatch them.',
      ),
    ).toBeTruthy();

    const orders = [{ ...state.orders[0], stage: 'pickup' as const }];
    board.rerender(createElement(DispatchBoard, { state: { ...state, orders } }));
    const region = board.getByRole('region', { name: 'Dispatch board table' });
    expect(region.tabIndex).toBe(0);
    const table = within(region).getByRole('table', {
      name: 'Every relief order: truck, warehouse, destination, route and status',
    });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Truck', 'From', 'To', 'Load', 'Route', 'Status', 'Directions']);
    expect(within(table).getByRole('rowheader', { name: 'Relief truck 1' })).toBeTruthy();
    const link = within(table).getByRole('link', {
      name: 'Open in Google Maps for Relief truck 1 (opens in a new tab)',
    });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    board.unmount();
  });
});

describe('map description', () => {
  it('uses singular and plural words correctly', () => {
    const state = makeState();
    expect(describeMap(state)).toBe(
      '1 hazard zone, 2 trucks (1 blocked), 1 warehouse, 2 relief requests and 1 safe route around Guindy, Saidapet and Adyar.',
    );
  });
});
