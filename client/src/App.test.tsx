import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { App } from './App';
import { FakeEventSource, makeState, STATUS } from './test/fixtures';

type Handler = (init?: RequestInit) => Response | Promise<Response>;

function stubFetch(routes: Record<string, Handler>) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const handler = routes[url];
    // A fresh Response per call: bodies can only be read once.
    return Promise.resolve(
      handler ? handler(init) : Response.json({ error: 'Not Found' }, { status: 404 }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const defaultRoutes = (): Record<string, Handler> => ({
  '/api/state': () => Response.json(makeState()),
  '/api/status': () => Response.json(STATUS),
});

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('ReliefSwarm site', () => {
  it('renders the full story with no detectable accessibility violations', async () => {
    stubFetch(defaultRoutes());
    const { container } = render(<App />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'ReliefSwarm — Autonomous Emergency Response & Supply Chain Logistics Swarm',
      }),
    ).toBeTruthy();
    expect(screen.getByText('Floods cut roads.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Six agents. Six Google services.' })).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(12);
    expect(await screen.findByText('People reached')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Skip to the command centre' }).getAttribute('href'),
    ).toBe('#command-centre');

    expect(await axe(container)).toHaveProperty('violations', []);
  });

  it('shows KPIs, the map and the service status from the snapshot', async () => {
    stubFetch(defaultRoutes());
    render(<App />);

    const reached = (await screen.findByText('People reached')).closest('div');
    expect(reached?.textContent).toContain('120');
    expect(reached?.textContent).toContain('of 150');
    expect(screen.getByRole('img', { name: /1 flood zone, 2 trucks \(1 blocked\)/ })).toBeTruthy();
    expect(await screen.findByText('road-graph A*')).toBeTruthy();
    expect(screen.getByText('off · rule engine')).toBeTruthy();
    expect(screen.getByText('Dispatched Relief truck 1 for request-1.')).toBeTruthy();
  });

  it('follows the live stream on its own, with no start button', async () => {
    stubFetch(defaultRoutes());
    render(<App />);
    await screen.findByText('People reached');
    expect(screen.queryByRole('button', { name: /start|pause|advance/i })).toBeNull();
    const source = FakeEventSource.instances.at(-1);
    expect(source?.url).toBe('/api/stream');

    const flooded = makeState();
    flooded.hazards = [{ ...flooded.hazards[0], severity: 5 }];
    act(() => source?.emit('state', flooded));
    expect(await screen.findByText(/Live · \d\d:\d\d/)).toBeTruthy();
    expect(screen.getByText(/Adyar riverbank: flood severity 5\/5/)).toBeTruthy();
  });

  it('reads out a situation report, stock and real helplines', async () => {
    stubFetch(defaultRoutes());
    render(<App />);
    const report = await screen.findByRole('region', { name: 'Situation report' });
    expect(within(report).getByText('1 of 2 relief trucks are blocked by water.')).toBeTruthy();
    expect(
      within(report).getByText(/1 of 2 relief requests delivered; 30 people still waiting/),
    ).toBeTruthy();
    const stock = screen.getByRole('table', { name: 'Warehouse stock (units)' });
    expect(within(stock).getByRole('rowheader', { name: 'Guindy medical depot' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '112' }).getAttribute('href')).toBe('tel:112');
    expect(screen.getByRole('link', { name: '1070' })).toBeTruthy();
  });

  it('offers the map as a table', async () => {
    stubFetch(defaultRoutes());
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show as table' }));
    const table = screen.getByRole('table', { name: 'Everything on the operations map' });
    expect(within(table).getByRole('rowheader', { name: 'Adyar riverbank' })).toBeTruthy();
    expect(within(table).getByText('Blocked by flood')).toBeTruthy();
  });

  it('simulates heavier rain through the API', async () => {
    const fetchMock = stubFetch({
      ...defaultRoutes(),
      '/api/sim/escalate': () => {
        const worse = makeState({ stormLevel: 4 });
        worse.hazards = [{ ...worse.hazards[0], severity: 4 }];
        return Response.json(worse);
      },
    });
    render(<App />);
    await screen.findByText('People reached');
    fireEvent.click(screen.getByRole('button', { name: 'Simulate heavier rain' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/sim/escalate',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(await screen.findByText(/flood severity 4\/5/)).toBeTruthy();
  });

  it('sends a relief request and shows server field errors', async () => {
    let reply: Handler = () =>
      Response.json(
        { error: 'Invalid request body', fieldErrors: { peopleAffected: ['Too small'] } },
        { status: 400 },
      );
    const fetchMock = stubFetch({ ...defaultRoutes(), '/api/requests': (init) => reply(init) });
    render(<App />);
    const send = await screen.findByRole('button', { name: 'Send relief request' });

    fireEvent.click(send);
    expect(await screen.findByText('Too small')).toBeTruthy();
    expect(screen.getByLabelText('People affected').getAttribute('aria-invalid')).toBe('true');

    reply = () => Response.json({ ...makeState().requests[0], id: 'request-3' }, { status: 201 });
    fireEvent.click(send);
    expect(await screen.findByText(/Request request-3 received for Saidapet/)).toBeTruthy();
    const body = JSON.parse(
      String(fetchMock.mock.calls.find(([url]) => url === '/api/requests')?.[1]?.body),
    ) as { peopleAffected: number; items: { item: string }[] };
    expect(body.peopleAffected).toBe(120);
    expect(body.items.map((i) => i.item)).toEqual(['water', 'food']);
  });

  it('validates the request form before calling the server', async () => {
    const fetchMock = stubFetch(defaultRoutes());
    render(<App />);
    fireEvent.change(await screen.findByLabelText('People affected'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'water' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'food' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send relief request' }));
    expect(screen.getByText('Enter how many people need help (1 or more).')).toBeTruthy();
    expect(screen.getByText('Choose at least one supply.')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/requests')).toBe(false);
  });

  it('lets the visitor fly the globe to the affected area', () => {
    stubFetch(defaultRoutes());
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Fly to the affected area' }));
    expect(screen.getByText('Showing Chennai, India — flood-affected area')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to the whole planet' })).toBeTruthy();
  });

  it('explains when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
    render(<App />);
    expect(await screen.findByText('Offline')).toBeTruthy();
    expect(screen.getByText(/could not be reached/)).toBeTruthy();
  });
});
