import { useEffect, useState } from 'react';
import { GlobeHero } from './components/globe/GlobeHero';

const capabilities = [
  ['Weather Sentinel and Fleet Tracker', 'monitors weather conditions and vehicle locations'],
  ['Supply Scout', 'identifies available supplies'],
  ['Route Planner', 'determines safe delivery routes'],
  ['Needs Assessor and Coordinator', 'autonomously coordinates relief orders and deliveries'],
];

export function App() {
  const [status, setStatus] = useState<'Checking…' | 'OK' | 'Unavailable'>('Checking…');

  useEffect(() => {
    const controller = new AbortController();
    async function checkHealth() {
      try {
        const response = await fetch('/api/health', { signal: controller.signal });
        const healthy = response.ok && (await response.json())?.status === 'ok';
        if (!controller.signal.aborted) setStatus(healthy ? 'OK' : 'Unavailable');
      } catch {
        if (!controller.signal.aborted) setStatus('Unavailable');
      }
    }
    void checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header>
        <div className="frame masthead">
          <span className="brand">ReliefSwarm</span>
          <span className="health" role="status">
            API health <strong data-status={status}>{status}</strong>
          </span>
        </div>
      </header>
      <main id="main" className="frame" tabIndex={-1}>
        <h1>Autonomous Emergency Response &amp; Supply Chain Logistics Swarm</h1>
        <GlobeHero />
        <section aria-labelledby="agents">
          <h2 id="agents">A collaborative network of specialised AI agents</h2>
          <p className="section-note">Planned capabilities for disaster relief operations</p>
          <ul className="capabilities">
            {capabilities.map(([agents, capability]) => (
              <li key={capability}>
                <h3>{capability}</h3>
                <p>{agents}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer>
        <div className="frame">
          <a href="/api/health">View API health response</a>
        </div>
      </footer>
    </>
  );
}
