Phase 2 is implemented and ready for Claude’s review. The changes are uncommitted on `main`.

Gemini can propose dispatches through five tools. The server validates stock, truck capacity, and both route legs before applying an order. The demo falls back to rule-based dispatch when Gemini is unavailable. Trucks now carry 2,000–8,000 kg, and route decisions name the floods they avoided.

`/api/stream` sends a snapshot followed by events and state changes. Automatic ticks stop when the last client disconnects. `/api/status` reports the integration modes.

| Command         | Final result                                             |
| --------------- | -------------------------------------------------------- |
| `npm run lint`  | **PASS** — ESLint and Prettier                           |
| `npm test`      | **PASS** — 98 tests across 20 files: 94 server, 4 client |
| `npm run build` | **PASS** — both workspaces type-checked and built        |

Google integrations were tested with offline fakes. SSE tests used loopback HTTP. The existing client accessibility test passed with jsdom’s canvas warning.

### Files created and changed

| Area                   | Created                                                                                               | Changed                                                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/src/agents/`   | `coordinatorTools.ts`, `dispatch.ts`, `geminiCoordinator.ts`, `prompts.ts`                            | `fleetTracker.ts`, `routePlanner.ts`, `ruleCoordinator.ts`, `weatherSentinel.ts`                                                            |
| `server/src/services/` | `gemini.ts`, `index.ts`, `routes.ts`, `store.ts`, `weather.ts`                                        |                                                                                                                                             |
| Other `server/src/`    | `lib/polyline.ts`, `routes/stream.ts`                                                                 | `app.ts`, `config.ts`, `domain/types.ts`, `routes/api.ts`, `sim/engine.ts`, `sim/journeys.ts`, `sim/scenario.ts`                            |
| `server/test/`         | Tests for Gemini, Gemini coordinator, integration ticks, polyline, routes, store, stream, and weather | API, domain, engine, fleet tracker, health, needs assessor, route planner, rule coordinator, and weather sentinel tests, plus `fixtures.ts` |
| Repository root        |                                                                                                       | `.env.example`, `Dockerfile`, `README.md`, `package.json`, `package-lock.json`                                                              |

The minimum Node version and both Docker stages were raised to **Node 22** to match the installed Google SDKs. No additional packages were needed or installed.
