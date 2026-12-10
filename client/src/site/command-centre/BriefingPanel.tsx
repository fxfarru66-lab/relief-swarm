import { useState } from 'react';
import { api } from '../../api/client';
import type { Briefing } from '../../api/types';

/** On-demand commander's briefing. Gemini writes it when configured; rules otherwise. */
export function BriefingPanel() {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function ask() {
    setBusy(true);
    setFailed(false);
    try {
      setBriefing(await api.briefing());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cc-panel cc-briefing" aria-labelledby="briefing-title" aria-busy={busy}>
      <div className="cc-briefing-head">
        <h3 id="briefing-title">Commander&apos;s briefing</h3>
        <button
          type="button"
          className="btn-glass btn-glass--dark"
          onClick={() => void ask()}
          disabled={busy}
        >
          {busy ? 'Briefing…' : briefing ? 'Refresh briefing' : 'Ask Gemini for a briefing'}
        </button>
      </div>
      <div aria-live="polite">
        {failed && <p role="alert">The briefing could not be loaded. Please try again.</p>}
        {briefing && (
          <>
            <p className="cc-briefing-source">
              {briefing.source === 'gemini'
                ? 'Written by Gemini from live swarm data'
                : 'Rule-based summary (Gemini not configured or unavailable)'}
            </p>
            <p className="cc-briefing-headline">{briefing.headline}</p>
            <h4>Risks</h4>
            <ul>
              {briefing.risks.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <h4>Next actions</h4>
            <ul>
              {briefing.actions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
