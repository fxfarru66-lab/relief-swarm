# Codex task — Phase 0: scaffold

Read AGENTS.md and docs/PLAN.md first. Work only inside this repo. Do NOT create git branches. Do not commit; Claude reviews and commits.

Build the project skeleton:

1. Root `package.json` with npm workspaces `client` and `server`; root scripts: `dev` (runs both), `build`, `test`, `lint`, `format`, `start` (runs built server). Node >=20 engines field.
2. `server/`: TypeScript strict, Express app split into `src/app.ts` (exports createApp) and `src/index.ts` (listens on process.env.PORT || 8080). Add helmet, compression, express-rate-limit on /api, CORS restricted via env ALLOWED_ORIGIN, JSON body limit 100kb, pino logger (JSON, Cloud Logging friendly). Route `GET /api/health` -> {status:"ok"}. In production serve `client/dist` statically with SPA fallback. Central error handler that never leaks stack traces. A `src/config.ts` that reads env with zod validation.
3. `client/`: Vite + React 18 + TypeScript strict. Minimal accessible shell: <header>, skip link, <main id="main">, <footer>; a page titled "ReliefSwarm — Autonomous Emergency Response & Supply Chain Logistics Swarm" that fetches /api/health and shows status. Dark theme CSS variables in `src/styles/tokens.css` (WCAG AA contrast). Vite dev proxy /api -> localhost:8080.
4. Tooling: ESLint flat config (typescript-eslint, react-hooks, jsx-a11y), Prettier, Vitest in both workspaces. Tests: server `test/health.test.ts` with supertest; client `src/App.test.tsx` with @testing-library/react + vitest-axe asserting no a11y violations (mock fetch).
5. `Dockerfile` multi-stage (node:20-alpine build -> slim runtime with only prod deps + dist), non-root user, `EXPOSE 8080`. `.dockerignore`. `.env.example` listing: PORT, ALLOWED_ORIGIN, GEMINI_API_KEY, GOOGLE_MAPS_API_KEY (server), VITE_GOOGLE_MAPS_BROWSER_KEY, GCP_PROJECT_ID.
6. `README.md` skeleton: title, the problem statement quote from AGENTS.md, sections (Features, Architecture, Google Services, Run locally, Tests, Deploy to Cloud Run) with TODO-free placeholder text describing intent.

Finish by running `npm install`, `npm run lint`, `npm test`, `npm run build` and fix until all pass. In your final message list files created and the exact pass/fail output of each command.
