import { useDisasters } from './hooks/useDisasters';
import { useReveal } from './hooks/useReveal';
import { useSwarm } from './hooks/useSwarm';
import { CommandCentre } from './site/command-centre/CommandCentre';
import { InkPage } from './site/InkPage';

export function App() {
  const swarm = useSwarm();
  const disasters = useDisasters();
  useReveal(swarm.state !== null);
  return (
    <>
      <a className="skip-link" href="#command-centre">
        Skip to the command centre
      </a>
      {/* The template's intro plays every visit; a click or key press skips it. */}
      <InkPage state={swarm.state} disasters={disasters} skipLoader={false}>
        <CommandCentre swarm={swarm} />
      </InkPage>
    </>
  );
}
