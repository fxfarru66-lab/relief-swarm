import { useEffect, useRef, useState } from 'react';
import { useSwarm } from './hooks/useSwarm';
import { CommandCentre } from './site/command-centre/CommandCentre';
import { InkPage } from './site/InkPage';

const SEEN_KEY = 'reliefswarm:intro-seen';

/** The loader plays once per browser session. */
function useSeenIntro() {
  const [seen] = useState(() => {
    try {
      return sessionStorage.getItem(SEEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Storage blocked (private mode): the loader simply plays again.
    }
  }, []);
  return seen;
}

export function App() {
  const swarm = useSwarm();
  const skipLoader = useSeenIntro();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { start, connection } = swarm;

  // The swarm comes alive the first time the command centre scrolls into view.
  const autoStarted = useRef(false);
  useEffect(() => {
    const el = document.getElementById('command-centre');
    if (!el || typeof IntersectionObserver === 'undefined' || connection !== 'paused') return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !autoStarted.current) {
        autoStarted.current = true;
        start();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [start, connection]);

  const startAndShow = () => {
    autoStarted.current = true;
    start();
    const heading = headingRef.current;
    heading?.scrollIntoView({ block: 'start' });
    heading?.focus({ preventScroll: true });
  };

  return (
    <>
      <a className="skip-link" href="#command-centre">
        Skip to the command centre
      </a>
      <InkPage state={swarm.state} skipLoader={skipLoader} onStart={startAndShow}>
        <CommandCentre ref={headingRef} swarm={swarm} />
      </InkPage>
    </>
  );
}
