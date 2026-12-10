# Codex task — Phase 3: the frontend (dark emergency control room)

Read AGENTS.md and docs/PLAN.md first. Work only inside `client/` (plus README screenshots section if useful). No git branches, no commits.
NETWORK: npm is NOT reachable; do not run npm install. Already installed in `client`: `three` r158 (globe, already built in components/globe),
`@vis.gl/react-google-maps` (v1), `vitest-canvas-mock` (dev). React 18, Vite, TS strict.
Be economical: reuse components, no new dependencies, no lorem text, no placeholder TODOs.

## Data (server already exists — read server/src/domain/types.ts and server/src/routes/*.ts for exact shapes)

- `GET /api/state` snapshot, `GET /api/stream` SSE (`snapshot`, `events`, `state`), `GET /api/status`,
  `POST /api/sim/escalate`, `POST /api/sim/tick`, `POST /api/requests`.
- `src/api/` — typed client + `useSwarmStream()` hook (EventSource, reconnect with backoff, last 200 events kept).
  Share types by importing type-only from the server domain file is NOT allowed (separate builds): copy minimal TS types into `client/src/api/types.ts`.

## Layout (one page, semantic, keyboard-first)

1. **Hero** — headline uses the exact phrase "Autonomous Emergency Response & Supply Chain Logistics Swarm"; sub-line paraphrases the problem
   statement. The existing `GlobeHero` (components/globe, three.js, already built) focused on Chennai with markers for hazard zones (red, sized by severity) and warehouses (teal). Lazy-load the globe
   component (`React.lazy`); render a static SVG/gradient fallback when `prefers-reduced-motion: reduce` or WebGL unavailable. CTA buttons:
   "Start live scenario" (opens stream) and "Escalate storm".
2. **Integration strip** — chips from `/api/status`: Gemini (off/standby/live/fallback), Weather, Routes, Store. Plain text labels, not colour-only.
3. **KPI tiles** — people served, deliveries completed, trucks active, flood zones active, routes re-planned around hazards.
4. **Command centre grid**:
   - **Operations map**: if `VITE_GOOGLE_MAPS_BROWSER_KEY` is set use `@vis.gl/react-google-maps` (dark map style; polygons for hazards,
     markers for trucks/warehouses/requests, polylines for active safe routes). Otherwise an **SVG schematic map** drawn from the road graph
     lat/lng (projected to viewBox) with the same layers. Both have `role="img"` + `aria-label` summary, and a toggle "Show as table".
   - **Swarm Feed**: live agent events, newest first, agent badge (icon + name), kind, time. Container is `aria-live="polite"` and only
     announces decision/warning events (avoid flooding screen readers). "Pause feed" button.
   - **Orders & fleet tables**: real `<table>` with `<caption>` and `scope` headers — vehicles (status, load/capacity, destination),
     relief requests (priority, people affected, items, status).
   - **New relief request form**: labelled inputs (location preset select of the seeded neighbourhoods, item + qty rows, people affected, note),
     client-side validation messages tied via `aria-describedby`, shows server field errors from the 400 response.
5. **How it works** — 6 agent cards mapping each agent to the problem-statement phrase it fulfils (alignment!), and the Google services used.
6. Footer: project name, "Built with Gemini, Google Maps Platform, Cloud Run, Firestore".

## Design

- Dark control-room theme from `src/styles/tokens.css` (extend it): near-black blue background, signal colours — hazard red, safe-route teal,
  warning amber, info slate. All text ≥ 4.5:1 contrast; never colour-only meaning (pair with icon/text).
- Subtle motion only (feed item fade, pulsing hazard markers); all disabled under reduced motion.
- Responsive: single column < 768px, 12-col grid on desktop. Visible focus rings. Skip link to `#command-centre`.
- Inline SVG icons (no icon library).

## Tests (vitest + @testing-library/react, all offline)

- Add `vitest-canvas-mock` to client test setup (removes the jsdom canvas noise).
- Mock `EventSource` and `fetch`. Test: feed renders streamed events; integration chips reflect status; table toggle shows map data as a table;
  request form shows validation errors and server field errors; reduced-motion renders the static hero fallback.
- axe (vitest-axe) on the full page with mocked data: zero violations.

Finish by running `npm run lint`, `npm test`, `npm run build` and fix until all pass. Keep the client bundle lean (report gzip size).
Final message: files created, test counts, exact pass/fail of each command, bundle size.
