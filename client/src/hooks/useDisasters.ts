import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Disaster } from '../components/globe/markers';

export interface DisasterFeed {
  source: 'gdacs' | 'unavailable';
  updatedAt: string;
  events: Disaster[];
}

/** Real disasters happening now (GDACS, via our server). Loads once; empty on failure. */
export function useDisasters() {
  const [feed, setFeed] = useState<DisasterFeed | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api
      .disasters(controller.signal)
      .then(setFeed)
      .catch(() => {
        if (!controller.signal.aborted)
          setFeed({ source: 'unavailable', updatedAt: '', events: [] });
      });
    return () => controller.abort();
  }, []);
  return feed;
}
