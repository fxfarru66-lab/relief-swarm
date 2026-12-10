# AGENTS.md — rules for every AI agent in this repo (Codex, Antigravity, Claude)

Project: **ReliefSwarm** — Autonomous Emergency Response & Supply Chain Logistics Swarm (PromptWars).
Read `docs/PLAN.md` before starting any task. Claude Code is the instructor/reviewer; Codex builds.

## Problem statement (the grader checks alignment against this — keep it visible)
> An AI-powered emergency response and supply chain platform that coordinates essential supply
> distribution during disasters. It **monitors weather conditions and vehicle locations**,
> **identifies available supplies** from regional suppliers, **determines safe delivery routes**
> around affected areas, and **autonomously coordinates relief orders and deliveries** through a
> **collaborative network of specialised AI agents**.

## Hard submission rules (breaking any = disqualified)
- Repo stays **public, ONE branch (`main`), under 10 MB**. Never create branches. Never commit
  `node_modules`, `dist`, datasets, videos, `.blend/.fbx`, or uncompressed 3D/textures.
- 3D assets: only Draco/Meshopt-compressed `.glb` in `client/public/models/`, total < 3 MB.
- App deploys as ONE Cloud Run service (Express serves API + built client). Must listen on `$PORT`.

## Scoring parameters — every change must respect all 7
1. **Code quality** — TypeScript `strict`, ESLint + Prettier clean, small single-purpose modules, no dead code.
2. **Security** — no secrets in code (use env / Secret Manager); validate every request body with `zod`;
   `helmet`, rate limiting, strict CORS; Gemini/Routes/Weather keys used server-side only;
   treat user free text as untrusted before it reaches a prompt.
3. **Efficiency** — cache external API responses (weather ~5 min); never call Gemini per GPS tick;
   lazy-load 3D (`React.lazy`), memoise heavy components, multi-stage Docker image.
4. **Testing** — Vitest unit tests for every agent + pure function; supertest for API routes;
   mock all external services (tests must never hit Gemini or Google APIs); axe accessibility test.
5. **Accessibility** — semantic landmarks, skip link, full keyboard nav, visible focus,
   `aria-live` for the agent feed, WCAG AA contrast, `prefers-reduced-motion` disables 3D/animation,
   every 3D/map view has an equivalent HTML table.
6. **Problem alignment** — UI headings and README use the exact phrases in bold above.
7. **Google services** — Gemini (Vertex AI / AI Studio), Maps JS, Routes API, Weather API,
   Firestore, Secret Manager, Cloud Run, Cloud Logging. Each must do a real job.

## Architecture
```
client/            Vite + React + TS (UI, 3D hero, map, feed, tables)
server/src/
  agents/          weatherSentinel, fleetTracker, supplyScout, routePlanner, needsAssessor, coordinator
  services/        gemini, maps/routes, weather, firestore  (thin adapters, all mockable)
  routes/          express routers (/api/...)
  sim/             seeded flood scenario + vehicle tick simulator
  lib/             geo (hazard polygon intersection), validation schemas, logger
server/test/       vitest + supertest
```
- Agents are **deterministic pure logic**; Gemini only orchestrates/explains in `coordinator`.
  If `GEMINI_API_KEY`/Vertex is unavailable, coordinator falls back to rule-based dispatch.
- Live updates to the client via **Server-Sent Events** (`/api/stream`).

## Conventions
- Node 20+, npm workspaces (`client`, `server`). Scripts at root: `dev`, `build`, `test`, `lint`, `start`.
- Commit messages: conventional commits (`feat:`, `fix:`, `test:`, `docs:`).
- Before finishing a task: `npm run lint && npm test && npm run build` must pass. Report results honestly.
- Design references dropped in `design/inbox/` (21st.dev, GetLayers prompts) are **inspiration**:
  keep our tokens/theme, rebuild for Vite (not Next.js), keep them accessible and light.
