import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { GlobeHero } from './GlobeHero';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('labels the fallback with snapshot counts and focuses on Chennai from the button', async () => {
  const snapshot = {
    hazards: [{ id: 'flood', polygon: [{ lat: 13, lng: 80 }], severity: 3 }],
    suppliers: [{ id: 'depot', location: { lat: 14, lng: 81 } }],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(snapshot)),
  );
  render(<GlobeHero />);

  expect(
    await screen.findByRole('img', {
      name: /1 active flood zone and 1 relief warehouse marked/i,
    }),
  ).toBeTruthy();
  const status = screen.getByText('Showing the whole planet');
  fireEvent.click(screen.getByRole('button', { name: 'Fly to the affected area' }));
  expect(status.textContent).toMatch(/Chennai/);
  expect(screen.getByRole('button', { name: 'Back to global view' })).toBeTruthy();
});
