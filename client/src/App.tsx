import { useEffect, useState } from 'react';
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
  return (
    <>
      <a className="skip-link" href="#command-centre">
        Skip to the command centre
      </a>
      <InkPage state={swarm.state} skipLoader={skipLoader}>
        <CommandCentre swarm={swarm} />
      </InkPage>
    </>
  );
}
