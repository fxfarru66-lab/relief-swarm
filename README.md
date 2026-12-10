# ReliefSwarm — Autonomous Emergency Response & Supply Chain Logistics Swarm

> An AI-powered emergency response and supply chain platform that coordinates essential supply
> distribution during disasters. It **monitors weather conditions and vehicle locations**,
> **identifies available supplies** from regional suppliers, **determines safe delivery routes**
> around affected areas, and **autonomously coordinates relief orders and deliveries** through a
> **collaborative network of specialised AI agents**.

## Features

The React shell reports API health. The server runs a seeded Chennai flood scenario with six relief trucks.

| Platform capability                                   | Agent responsibility                                                                                     |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| monitors weather conditions and vehicle locations     | Weather Sentinel derives hazard zones from rainfall. Fleet Tracker updates truck positions and capacity. |
| identifies available supplies                         | Supply Scout locates stock in regional warehouses.                                                       |
| determines safe delivery routes                       | Route Planner checks candidate routes against active hazards.                                            |
| autonomously coordinates relief orders and deliveries | Needs Assessor prioritises requests. Coordinator assigns supplies, a vehicle and a route.                |

## Architecture

The `client` workspace contains the Vite and React interface. The `server` workspace exports an Express app separately from its listener so Supertest can exercise the same middleware used in production. In development Vite proxies `/api` to port 8080. In production Express serves the compiled interface and API from one origin.

Gemini can call the agents to identify stock, plan routes and propose dispatches. The server validates each shipment and uses rule-based dispatch when Gemini is unavailable. Open `/api/stream` to receive a `snapshot`, followed by `events` and `state` messages. Apply each state's changed top-level fields to the snapshot and append the new events. Automatic ticks run while a stream is connected.

## Google Services

Cloud Run is the deployment target. The server writes structured JSON to standard output for Cloud Logging. The demo defaults to simulated rainfall, graph routing, rule-based dispatch and in-memory storage. The optional server integrations use Gemini (AI Studio or Vertex), Weather API, Routes API and Firestore. See `.env.example` for settings and `/api/status` for integration modes. Status starts with the configuration and reflects the latest coordinator decision, weather readings and active routes. Each route records its source. The browser map and deployment of keys through Secret Manager are planned.

## Run locally

Use Node.js 22 or newer and run these commands from the repository root.

```sh
npm install
npm run dev
```

Open `http://localhost:5173`. The API responds at `http://localhost:8080/api/health` with `{"status":"ok"}`. Health checks work without Google credentials. To configure the service, copy `.env.example` to `.env` in the repo root. Set `ALLOWED_ORIGIN` to the exact origin for cross-origin browser access. Leaving it unset supports same-origin use. The `VITE_GOOGLE_MAPS_BROWSER_KEY` is intended for the future browser map and will be public at build time.

To run both parts from Express locally, stop the development servers and run the following. Open `http://localhost:8080`.

```sh
npm run build
npm start
```

## Tests

```sh
npm run lint
npm test
npm run build
```

Lint checks the source with ESLint and the scaffold's formatting with Prettier. Server tests cover the health endpoint, HTTP safeguards, configuration and production SPA routing. Client tests mock fetch and use Testing Library and axe to check the shell, its status announcements and its skip link. The build type-checks both workspaces and produces `client/dist` and `server/dist`.

## Deploy to Cloud Run

With an active Google Cloud project and the Cloud Run, Cloud Build and Artifact Registry APIs enabled, run this command from the repo root, replacing `REGION` with the deployment region.

```sh
gcloud run deploy relief-swarm --source . --region REGION --allow-unauthenticated
```

The Docker build compiles both workspaces. The runtime image runs as the `node` user, installs the server's production dependencies and listens on the port Cloud Run supplies. Open the returned service URL and its `/api/health` endpoint to verify the deployment. [Cloud Run container contract](https://cloud.google.com/run/docs/container-contract)
