# ReliefSwarm — Autonomous Emergency Response & Supply Chain Logistics Swarm

> An AI-powered emergency response and supply chain platform that coordinates essential supply
> distribution during disasters. It **monitors weather conditions and vehicle locations**,
> **identifies available supplies** from regional suppliers, **determines safe delivery routes**
> around affected areas, and **autonomously coordinates relief orders and deliveries** through a
> **collaborative network of specialised AI agents**.

**Live demo (submitted link):** https://relief-swarm-ten.vercel.app

**Same build on Google Cloud Run:** https://relief-swarm-735732153421.asia-south1.run.app (Mumbai, `asia-south1`; Gemini key from Secret Manager)

On both, `/api/status` reports `gemini: "standby"` until the first model call (Gemini is configured but only called when there is work), then `"live"`. Press **Ask Gemini for a briefing** to see it.

## What it does

ReliefSwarm is for any disaster that cuts roads: cyclones, floods, earthquakes, wildfires and volcanic eruptions.

1. **Real disasters, right now.** A photographic 3D Earth shows live events from [GDACS](https://www.gdacs.org) (the UN/EU Global Disaster Alert and Coordination System). The server fetches all six event types, caches them for 15 minutes, validates them with zod and ranks them by alert level. Scrolling flies the globe to the most severe event; chips fly to the others.
2. **A command centre that runs itself.** A seeded Chennai cyclone-and-flood scenario (modelled on Cyclone Michaung, December 2023) runs continuously. Six agents watch the weather, track trucks, find stock, plan routes around hazards and dispatch relief. No one presses a button.
3. **A real 3D map.** Hazard zones rise out of the streets as red columns (taller = more severe) among 3D buildings, with safe routes, trucks, warehouses and requests on top: Google's tilted vector map when a browser key is configured, MapLibre on OpenFreeMap's open vector tiles otherwise.
4. **Disasters on demand.** "Generate a disaster" reports a building collapse, fire, landslide or chemical spill on the busiest live route. The agents treat it as a hazard, reroute every truck around it and clear it after an hour of simulated time. "Simulate a stronger storm" raises the rainfall instead.
5. **People can ask for help.** The accessible request form validates in the browser and on the server, and the swarm picks the request up on its next tick. Real Indian emergency numbers (112, 1070, 1077) are one tap away.

| Problem statement asks for                            | ReliefSwarm agent                                                                                                                                                                                                                                                 |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| monitors weather conditions and vehicle locations     | Weather Sentinel derives hazard zones from live Chennai rainfall (Open-Meteo, or the Google Weather API when a key is set). Fleet Tracker updates truck positions and capacity, and takes GPS fixes from trucks' telematics at `POST /api/vehicles/:id/location`. |
| identifies available supplies                         | Supply Scout locates stock in regional warehouses.                                                                                                                                                                                                                |
| determines safe delivery routes                       | Route Planner checks candidate routes against active hazards.                                                                                                                                                                                                     |
| autonomously coordinates relief orders and deliveries | Needs Assessor prioritises requests. Coordinator assigns supplies, a vehicle and a route.                                                                                                                                                                         |
| collaborative network of specialised AI agents        | Each agent publishes events the others act on; the live situation report narrates every decision.                                                                                                                                                                 |

## Architecture

The `client` workspace contains the Vite and React interface. The `server` workspace exports an Express app separately from its listener so Supertest can exercise the same middleware used in production. In development Vite proxies `/api` to port 8080. In production Express serves the compiled interface and API from one origin.

Gemini can call the agents to identify stock, plan routes and propose dispatches. The server validates each shipment and uses rule-based dispatch when Gemini is unavailable. Open `/api/stream` to receive a `snapshot`, followed by `events` and `state` messages. Apply each state's changed top-level fields to the snapshot and append the new events. Automatic ticks run while a stream is connected.

The agents collaborate through a shared, append-only event log and state (a blackboard): each one reads what the others published that tick and adds its own findings, so every decision in the feed names the agent that made it.

| Endpoint                                     | Purpose                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                            | Liveness, service name and whether Gemini is configured                                                                   |
| `GET /api/status`                            | Which live services are on (Gemini, weather, routes, store)                                                               |
| `GET /api/state`                             | Full redacted simulation state                                                                                            |
| `GET /api/stream`                            | Server-sent events: snapshot, then changed state and new events                                                           |
| `GET /api/disasters`                         | Live global disasters (GDACS), cached 15 minutes                                                                          |
| `GET /api/briefing`                          | Gemini commander's briefing (structured JSON), 10 a minute                                                                |
| `POST /api/requests`                         | Report a relief need (zod-validated, sanitised, capped at 500 open)                                                       |
| `POST /api/vehicles/:id/location`            | GPS fix from a parked truck's telematics (`{ lat, lng }`, must be on-road; `X-Telemetry-Key` when `TELEMETRY_KEY` is set) |
| `POST /api/sim/tick` `/escalate` `/incident` | Advance the scenario, strengthen the storm, report an incident                                                            |

Commands share a 30-a-minute limit per client; the whole API allows 120 a minute.

## Engineering matrix

How the repository meets each evaluation parameter, with the files to look at.

| Parameter         | What is in place                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Where                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Code quality      | Strict TypeScript with `noUnusedLocals`/`noUnusedParameters`, ESLint (incl. jsx-a11y, `max-lines: 250` and `no-console` on all source) and Prettier at zero warnings, JSDoc on exported functions, domain folders, `createApp()` separate from `listen()`                                                                                                                                                                                                                                                                | `server/src/{agents,domain,security,services,routes,sim}`, `server/src/app.ts`, `server/src/index.ts`, `eslint.config.js`                                      |
| Security          | Helmet CSP plus COOP/CORP, HSTS preload and a deny-all `Permissions-Policy` (same headers on Vercel), `SECURITY.md` and `/.well-known/security.txt`, rate limits on `/api` (120/min), simulation commands (30/min) and Gemini briefings (10/min), a cap of 500 open relief requests, 100 kB JSON body limit, strict zod schemas with field-level 400s, HTML/control-character stripping on free text, secret redaction in logs and in the `/api/status` and `/api/state` responses, server-only keys, non-root container | `server/src/app.ts`, `server/src/routes/api.ts`, `server/src/domain/types.ts`, `server/src/security/`, `.env.example`, `Dockerfile`                            |
| Efficiency        | Bounded SHA-256-keyed LRU cache with TTL on Routes and Weather calls, a degree-box prefilter before every Haversine distance when snapping points to the road graph, route-cache keys rounded to about 11 m, deterministic hazard pre-filtering before any route is accepted, year-long immutable caching of fingerprinted assets, 15-minute GDACS cache, Gemini only called when there is work, vendor chunks (React, three, MapLibre) lazy-loaded off the first paint, one Express process serving API and UI          | `server/src/lib/lruCache.ts`, `server/src/services/`, `server/src/agents/routePlanner.ts`, `client/vite.config.ts`                                             |
| Testing           | 143 server tests (Vitest + Supertest), including `api.integration.test.ts` that drives the whole multi-agent workflow over HTTP and checks the abuse limits, and 37 client tests (Testing Library + axe). `npm run test:coverage` enforces thresholds: server 96% lines / 88% branches, client 87% lines (GPU-only WebGL files excluded). Fully offline and deterministic                                                                                                                                                | `server/test/api.integration.test.ts`, `server/test/`, `client/src/App.test.tsx`                                                                               |
| Accessibility     | Skip link, a visible Skip intro button, landmarks, labelled form fields with `role="alert"` errors, `aria-live` agent feed, text alternatives for the globe, an HTML dispatch table mirroring the 3D map, visible focus, reduced-motion guards in CSS and every animation                                                                                                                                                                                                                                                | `client/src/App.tsx`, `client/src/site/`, `client/src/styles/`                                                                                                 |
| Problem alignment | One callable agent module per capability in the brief, wired to real REST and SSE endpoints (see the table above)                                                                                                                                                                                                                                                                                                                                                                                                        | `server/src/agents/`, `server/src/routes/`                                                                                                                     |
| Google services   | Gemini via `@google/genai`: a function-calling coordinator (`FunctionCallingConfigMode.AUTO`) and a structured-output (`responseSchema`, JSON) commander's briefing, both with rule-based fallbacks and the briefing cached by situation; Google Maps directions links on every live order; Maps JavaScript, Routes and Weather APIs; Firestore; Cloud Run                                                                                                                                                               | `server/src/services/gemini.ts`, `server/src/agents/geminiCoordinator.ts`, `server/src/agents/briefing.ts`, `client/src/site/command-centre/DispatchBoard.tsx` |

## Google Services

| Service                         | Where it is used                                                                                                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gemini (AI Studio or Vertex AI) | Coordinator agent: function calling over the other agents' tools. Commander's briefing (`GET /api/briefing`): structured JSON output validated with zod and cached by situation. Rule-based fallbacks for both. |
| Maps JavaScript API             | Tilted vector street map of the scenario (key served by `/api/config`).                                                                                                                                         |
| Routes API                      | Route Planner's road routes when `GOOGLE_MAPS_API_KEY` is set.                                                                                                                                                  |
| Weather API                     | Weather Sentinel's live readings when `WEATHER_MODE=live` and a key is set; otherwise live rainfall comes from keyless Open-Meteo, with the seeded storm as the fallback.                                       |
| Firestore                       | Optional persistent store (`STORE=firestore`).                                                                                                                                                                  |
| Google Maps (directions links)  | Every row of the dispatch board opens the warehouse-to-request route in Google Maps; no key needed.                                                                                                             |
| Cloud Run + Cloud Logging       | Deployment target; the server logs structured JSON to stdout.                                                                                                                                                   |

Every integration is optional: with no keys the demo runs entirely on simulation and OpenFreeMap. `/api/status` reports which mode each service is in.

### Getting keys

- Gemini: [Google AI Studio API keys](https://aistudio.google.com/apikey)
- Maps JavaScript, Routes and Weather: create a key under [Credentials](https://console.cloud.google.com/apis/credentials), then enable [Maps JavaScript API](https://console.cloud.google.com/apis/library/maps-backend.googleapis.com), [Routes API](https://console.cloud.google.com/apis/library/routes.googleapis.com) and [Weather API](https://console.cloud.google.com/apis/library/weather.googleapis.com). Maps needs [billing](https://console.cloud.google.com/billing) enabled (the monthly free usage covers a demo).
- Use two keys: `GOOGLE_MAPS_BROWSER_KEY` restricted to the Maps JavaScript API and your site's HTTP referrers, and a server-only `GOOGLE_MAPS_API_KEY` restricted to Routes and Weather.

### How the agents use Gemini

**Coordinator (function calling).** Each round the server sends Gemini the situation and five tools, with `FunctionCallingConfigMode.AUTO`. Gemini chooses which agent to consult. The server runs the matching agent, returns its answer, and repeats for at most six rounds (`server/src/agents/prompts.ts`, `geminiCoordinator.ts`):

| Tool Gemini can call      | Agent behind it | What it returns                                           |
| ------------------------- | --------------- | --------------------------------------------------------- |
| `get_priorities`          | Needs Assessor  | Open relief requests ranked by people, medical need, wait |
| `find_supplies`           | Supply Scout    | Stocked warehouses and shipment weights for one request   |
| `list_available_vehicles` | Fleet Tracker   | Idle trucks and their free capacity in kilograms          |
| `plan_safe_route`         | Route Planner   | A route ID only if the path avoids every hazard           |
| `dispatch`                | Coordinator     | Reserves stock and assigns the truck after validation     |

`dispatch` is the only tool that changes anything, and the server re-checks stock, capacity and route safety before accepting it. Request notes reach Gemini as quoted data, never as instructions.

**Commander's briefing (structured output).** `GET /api/briefing` asks Gemini for JSON matching `responseSchema`: `{ headline, risks[1-3], actions[1-3] }`. The answer is validated again with zod, cached per situation, and replaced by a rule-based briefing if Gemini is unavailable (`server/src/agents/briefing.ts`).

`/api/status` shows `gemini` as `off` (no credentials), `standby` (configured, not yet called), `live` (last call succeeded) or `fallback` (last call failed, so rules took over).

## Run locally

Use Node.js 22 or newer and run these commands from the repository root.

```sh
npm install
npm run dev
```

Open `http://localhost:5173`. The API responds at `http://localhost:8080/api/health` with `{"status":"ok"}`. Health checks work without Google credentials. To configure the service, copy `.env.example` to `.env` in the repo root. Set `ALLOWED_ORIGIN` to the exact origin for cross-origin browser access. Leaving it unset supports same-origin use.

To run both parts from Express locally, stop the development servers and run the following. Open `http://localhost:8080`.

```sh
npm run build
npm start
```

## Tests

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Lint checks the source with ESLint and the scaffold's formatting with Prettier. Server tests (143) cover the agents, dispatch rules, Gemini fallback, the GDACS parser and cache, the LRU cache, XSS sanitising and secret redaction, HTTP safeguards (CSP, rate limits, the open-request cap, body limits), configuration and SPA routing. They never call the network, so they run the same in a container with no `.env`. Client tests (37) mock fetch and the event stream and use Testing Library and axe to check the whole page: the live globe chips, the situation report, the map's text alternative, the request form's validation and the offline state. The build type-checks both workspaces and produces `client/dist` and `server/dist`.

## Deploy to Cloud Run

With an active Google Cloud project and the Cloud Run, Cloud Build and Artifact Registry APIs enabled, run this command from the repo root, replacing `REGION` with the deployment region.

```sh
gcloud run deploy relief-swarm --source . --region REGION --allow-unauthenticated
```

The Docker build compiles both workspaces. The runtime image runs as the `node` user, installs the server's production dependencies and listens on the port Cloud Run supplies. Open the returned service URL and its `/api/health` endpoint to verify the deployment. [Cloud Run container contract](https://cloud.google.com/run/docs/container-contract)

### Free alternative: Vercel

`vercel.json` and `api/index.js` run the same Express app as one Vercel function, with the built client on Vercel's CDN and the same security headers. Import the repo in Vercel and deploy; no settings are needed.

## Credits

Earth textures: NASA Blue Marble and Black Marble (public domain), as packaged by the MIT-licensed [three-globe](https://github.com/vasturiano/three-globe). Disaster data: [GDACS](https://www.gdacs.org). 3D map tiles: [OpenFreeMap](https://openfreemap.org), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, rendered with [MapLibre GL JS](https://maplibre.org).
