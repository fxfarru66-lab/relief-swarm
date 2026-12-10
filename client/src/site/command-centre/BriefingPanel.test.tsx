import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { BriefingPanel } from './BriefingPanel';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('asks for a briefing and labels a Gemini answer, with no accessibility violations', async () => {
  const fetchMock = vi.fn(async () =>
    Response.json({
      headline: 'Canal flood blocks the north road.',
      risks: ['Clinic waits'],
      actions: ['Send Truck 2 west'],
      source: 'gemini',
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  const { container } = render(<BriefingPanel />);
  fireEvent.click(screen.getByRole('button', { name: 'Ask Gemini for a briefing' }));
  expect(await screen.findByText('Canal flood blocks the north road.')).toBeTruthy();
  expect(screen.getByText('Written by Gemini from live swarm data')).toBeTruthy();
  expect(screen.getByText('Send Truck 2 west')).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith('/api/briefing', undefined);
  expect(screen.getByRole('button', { name: 'Refresh briefing' })).toBeTruthy();
  expect((await axe(container)).violations).toEqual([]);
});

it('says plainly when the summary came from rules, and reports failures', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ headline: 'Quiet.', risks: ['None'], actions: ['Hold'], source: 'rules' }),
      )
      .mockResolvedValueOnce(Response.json({ error: 'Too Many Requests' }, { status: 429 })),
  );
  render(<BriefingPanel />);
  fireEvent.click(screen.getByRole('button', { name: 'Ask Gemini for a briefing' }));
  expect(await screen.findByText(/Rule-based summary/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh briefing' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/could not be loaded/);
});
