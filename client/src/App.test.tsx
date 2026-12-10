import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { App } from './App';
import { DISASTERS, FakeEventSource, makeState, STATUS } from './test/fixtures';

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
  '/api/disasters': () => Response.json(DISASTERS),
  '/api/config': () => Response.json({ mapsKey: null }),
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
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByText('Cyclones, floods and earthquakes cut roads.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Six agents. Six Google services.' })).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(12);
    expect(await screen.findByRole('region', { name: 'Situation report' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Skip to the command centre' }).getAttribute('href'),
    ).toBe('#command-centre');

    expect(await axe(container)).toHaveProperty('violations', []);
  });

  it('shows real disasters on the globe and flies to the one picked', async () => {
    stubFetch(defaultRoutes());
    render(<App />);
    expect(
      await screen.findByText(/Live · GDACS · 2 disasters active, 1 orange or red/),
    ).toBeTruthy();
    expect(screen.getByText(/Tropical cyclone · KAANI-26 · Orange alert/)).toBeTruthy();
    const report = screen.getByRole('link', { name: 'GDACS report' });
    expect(report.getAttribute('rel')).toBe('noreferrer');

    fireEvent.click(screen.getByRole('button', { name: 'Earthquake · Papua New Guinea' }));
    expect(screen.getByText('Showing Earthquake, Earthquake in Papua New Guinea')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Chennai scenario' }));
    expect(
      screen.getByRole('button', { name: 'Chennai scenario' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Whole planet' }));
    expect(screen.getByText('Showing the whole planet')).toBeTruthy();
  });

  it('still tells the story when the disaster feed is down', async () => {
    stubFetch({ ...defaultRoutes(), '/api/disasters': () => new Response('', { status: 503 }) });
    render(<App />);
    expect(
      await screen.findByText('Live disaster feed unavailable — showing the scenario'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Chennai scenario' })).toBeTruthy();
  });

  it('runs on its own and reads out a plain situation report', async () => {
    stubFetch(defaultRoutes());
    render(<App />);
    const report = await screen.findByRole('region', { name: 'Situation report' });
    expect(screen.queryByRole('button', { name: /start|pause|advance/i })).toBeNull();
    expect(within(report).getByText('1 of 2 relief trucks are blocked by water.')).toBeTruthy();
    // Shown in the list and announced once through the polite live region.
    expect(
      within(report).getAllByText(/Latest decision \(06:06 am IST\): Dispatched Relief truck 1/),
    ).toHaveLength(2);

    const board = screen.getByRole('region', { name: 'Dispatch board' });
    expect(within(board).getByText(/No trucks are out right now/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ask Gemini for a briefing' })).toBeTruthy();

    const source = FakeEventSource.instances.at(-1);
    expect(source?.url).toBe('/api/stream');
    const worse = makeState();
    worse.hazards = [{ ...worse.hazards[0], severity: 5 }];
    worse.orders = [...worse.orders, { ...worse.orders[0], id: 'order-2', stage: 'delivery' }];
    act(() => source?.emit('state', worse));
    const row = within(board).getByRole('row', { name: /Relief truck 1/ });
    expect(within(row).getByText('3.2 km · 9 min · avoids 1 hazard')).toBeTruthy();
    expect(
      within(row)
        .getByRole('link', { name: /Open in Google Maps/ })
        .getAttribute('href'),
    ).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
    expect(await screen.findByText(/Live · \d\d:\d\d [ap]m IST/)).toBeTruthy();
    expect(screen.getByText(/Adyar riverbank: flood severity 5\/5/)).toBeTruthy();
  });

  it('puts the scenario on a real map with a text alternative and legend', async () => {
    stubFetch({
      ...defaultRoutes(),
      '/api/status': () =>
        Response.json({
          ...STATUS,
          weather: 'live',
          rainfall: { source: 'Open-Meteo', peakMmHr: 0 },
        }),
    });
    render(<App />);
    const map = await screen.findByRole('region', { name: /street map of south-west Chennai/i });
    expect(map.getAttribute('aria-label')).toContain('2 trucks (1 blocked)');
    expect(
      await screen.findByText(/Peak rainfall is 0 mm\/hr across reporting zones/),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open-Meteo' }).getAttribute('href')).toBe(
      'https://open-meteo.com/',
    );
    expect(screen.getByRole('list', { name: 'Map legend' })).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('simulates a stronger storm through the API', async () => {
    const fetchMock = stubFetch({
      ...defaultRoutes(),
      '/api/sim/escalate': () => {
        const worse = makeState({ stormLevel: 4 });
        worse.hazards = [{ ...worse.hazards[0], severity: 4 }];
        return Response.json(worse);
      },
    });
    render(<App />);
    await screen.findByRole('region', { name: 'Situation report' });
    fireEvent.click(screen.getByRole('button', { name: 'Simulate a stronger storm' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/sim/escalate',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(await screen.findByText(/flood severity 4\/5/)).toBeTruthy();
  });

  it('generates a non-weather disaster that the swarm routes around', async () => {
    const fetchMock = stubFetch({
      ...defaultRoutes(),
      '/api/sim/incident': () => {
        const next = makeState();
        next.hazards = [
          {
            ...next.hazards[0],
            id: 'incident-1',
            name: 'Building collapse near Guindy medical depot',
            severity: 5,
            cause: 'Building collapse: debris blocks the road',
          },
        ];
        return Response.json(next);
      },
    });
    render(<App />);
    await screen.findByRole('region', { name: 'Situation report' });
    fireEvent.click(screen.getByRole('button', { name: 'Generate a disaster' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/sim/incident',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(
      await screen.findByText(/Building collapse near Guindy medical depot: severity 5\/5/),
    ).toBeTruthy();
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

  it('lists real Indian emergency numbers', async () => {
    stubFetch(defaultRoutes());
    render(<App />);
    expect(screen.getByRole('link', { name: '112' }).getAttribute('href')).toBe('tel:112');
    expect(screen.getByRole('link', { name: '1070' })).toBeTruthy();
    await screen.findByRole('region', { name: 'Situation report' });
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
