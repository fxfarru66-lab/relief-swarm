import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ReliefSwarm shell', () => {
  it('reports API health and has no detectable accessibility violations', async () => {
    // A fresh Response per call: the health check and the globe's state request each read a body.
    const fetchHealth = vi.fn(() => Promise.resolve(Response.json({ status: 'ok' })));
    vi.stubGlobal('fetch', fetchHealth);
    const { container } = render(<App />);

    expect(screen.getByRole('status').textContent).toContain('Checking');
    await screen.findByText('OK');
    expect(fetchHealth).toHaveBeenCalledWith('/api/health', { signal: expect.anything() });
    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink.getAttribute('href')).toBe('#' + screen.getByRole('main').id);
    const result = await axe(container);
    expect(result.violations).toEqual([]);
  });

  it.each([
    ['a network failure', () => Promise.reject(new Error('offline'))],
    ['an error response', () => Promise.resolve(new Response(null, { status: 503 }))],
    ['an unexpected payload', () => Promise.resolve(Response.json({ status: 'unknown' }))],
  ] as const)('announces an unavailable API after %s', async (_reason, fetchHealth) => {
    vi.stubGlobal('fetch', fetchHealth);
    render(<App />);
    await screen.findByText('Unavailable');
    expect(screen.getByRole('status').textContent).toContain('Unavailable');
  });
});
