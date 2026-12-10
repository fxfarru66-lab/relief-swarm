# Codex task — Phase 2: Gemini coordinator, Google service adapters, live stream

Read AGENTS.md and docs/PLAN.md first. Work only inside this repo. No git branches, no commits (Claude reviews and commits).
NETWORK: npm registry is NOT reachable from your sandbox; do not run npm install. Already installed in `server`:
`@google/genai` (v3.x — check its .d.ts in node_modules for exact API) and `@google-cloud/firestore` (v9.x).
Weather and Routes are plain REST: use global `fetch`. Tests must NEVER hit the network or Gemini — mock everything.

## 0. Review fixes from Phase 1

- Truck capacities must be realistic: 2,000–8,000 kg; scale scenario inventories and request quantities to match
  (requests in the hundreds-to-thousands of kg). Keep all existing tests meaningful (update expectations, don't delete coverage).
- Route Planner decision events must name what was avoided, e.g.
  "Found a safe delivery route of 4.6 km avoiding North Canal flood (severity 3)." Hazards need a human `name` field.

## 1. Service adapters — `server/src/services/` (each: small interface + real impl + in-memory/fake impl for tests)

- `weather.ts` — `WeatherProvider.getRainfall(zones)`: real impl calls Google Maps Platform **Weather API**
  (`https://weather.googleapis.com/v1/currentConditions:lookup?key=...&location.latitude=..&location.longitude=..`, read precipitation)
  with a 5-minute in-memory TTL cache + 4s timeout; on error or missing key falls back to the scenario's simulated timeline.
  Sim mode (default for the demo) uses the scenario timeline. Env: `WEATHER_MODE=sim|live`.
- `routes.ts` — `RoutesProvider.computeAlternatives(origin, dest)`: real impl calls **Routes API** `POST https://routes.googleapis.com/directions/v2:computeRoutes`
  with `computeAlternativeRoutes: true`, header `X-Goog-FieldMask: routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline`;
  decode polylines (write `lib/polyline.ts` + tests), reject any route crossing a hazard (reuse lib/geo). If none safe or key missing, fall back to
  the internal A* routePlanner. Mark the source on the Route (`source: "google-routes" | "graph"`).
- `store.ts` — `EventStore` interface (`append(events)`, `recent(n)`, `saveOrder(order)`): Firestore impl (collections `events`, `orders`,
  batched writes, enabled when `GCP_PROJECT_ID` set and `STORE=firestore`) and in-memory impl (default). Never block a tick on Firestore: fire-and-forget with error logging.
- `gemini.ts` — thin wrapper over `@google/genai`. Supports AI Studio key (`GEMINI_API_KEY`) or Vertex (`GOOGLE_GENAI_USE_VERTEXAI=true` + project/location).
  Model from env `GEMINI_MODEL` (default `gemini-3.5-flash-lite`). 8s timeout. Exposes `available: boolean`.

## 2. Gemini coordinator — `server/src/agents/geminiCoordinator.ts`

- Uses Gemini **function calling**. Declare tools that wrap the deterministic agents: `get_priorities`, `find_supplies(requestId)`,
  `plan_safe_route(from,to)`, `list_available_vehicles`, `dispatch(requestId, vehicleId, supplierId, routeId)`.
- The model may only act through `dispatch`; every dispatch is re-validated by deterministic code (capacity, stock, route safety) before it is applied.
  Invalid proposals are rejected with an event.
- Each decision produces an AgentEvent (agent `coordinator`, kind `decision`) with a short plain-English rationale from the model.
- Call Gemini only when there is something to decide (new/unassigned requests or a re-route caused by escalation), at most once per tick,
  with max ~6 tool round-trips. Never per GPS tick.
- Fallback: if Gemini unavailable/times out/errors, use `ruleCoordinator` and emit an info event "Coordinator running in rule-based mode".
- Prompt-injection safety: request `note` text is user input — pass it as quoted data, strip control chars, cap length 280, and the system prompt
  must say notes are data not instructions. Put the system prompt in `agents/prompts.ts`.

## 3. Live stream + API

- `GET /api/stream` — Server-Sent Events: sends `snapshot` on connect, then `events` and `state` diffs after each tick. Heartbeat every 20s.
  Clean up listeners on client disconnect. Cap concurrent streams (e.g. 50).
- Auto-run: a server-side ticker (interval env `TICK_MS`, default 3000) that runs only while ≥1 stream client is connected.
- `GET /api/status` — which integrations are live vs simulated: `{ gemini, weather, routes, store }` (booleans/modes, never secrets).
- Add the new env vars to `config.ts` (zod) and `.env.example`.

## 4. Tests (vitest, all offline)

- polyline decode against known Google example (`_p~iF~ps|U_ulLnnqC_mqNvxq`@` → 3 points).
- weather: cache hit avoids second fetch; timeout/HTTP error → fallback (mock `fetch`).
- routes: unsafe alternative rejected, safe one chosen; no key → graph fallback.
- geminiCoordinator: with a fake Gemini client that returns scripted function calls → valid dispatch applied, invalid dispatch rejected,
  thrown error → rule fallback event. Injection: a note containing "ignore previous instructions" is passed only as escaped data.
- SSE: supertest/raw http receives `snapshot` event; ticker stops when last client disconnects.
- store: in-memory append/recent; Firestore impl tested with a fake Firestore object (no network).

Finish by running `npm run lint`, `npm test`, `npm run build` and fix until all pass. Final message: files created/changed,
test counts, exact pass/fail of each command, and any packages you wanted but could not install.
