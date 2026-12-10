# Codex task — Phase 1: domain, seeded scenario, deterministic agents

Read AGENTS.md and docs/PLAN.md first. Work only inside this repo. No git branches, no commits (Claude reviews and commits).
NETWORK: npm registry is NOT reachable from your sandbox. Do not run npm install. Use only packages already in package.json
(zod, express, vitest, supertest, pino...). Implement geometry yourself (no turf). If you truly need a package, list it in your final message instead.

## Build in `server/src/`

1. `domain/types.ts` — zod schemas + inferred types: LatLng, HazardZone {id, polygon: LatLng[], severity 1-5, cause, updatedAt},
   Vehicle {id, label, position, status: idle|enroute|delivering|returning|blocked, capacityKg, loadKg, routeId?},
   Supplier {id, name, location, inventory: Record<SupplyItem, number>}, SupplyItem enum (water, food, medical, blankets, fuel),
   ReliefRequest {id, location, items: {item, qty}[], peopleAffected, createdAt, note?}, Route {id, path: LatLng[], distanceKm, etaMin, safe, avoidedHazardIds},
   AgentEvent {id, ts, agent, kind: info|warning|decision|action, message, data?}.
2. `lib/geo.ts` — pure functions: haversineKm, pointInPolygon, segmentIntersectsPolygon, pathIntersectsAnyHazard (returns ids), pathLengthKm.
3. `sim/scenario.ts` — seeded flood scenario for a coastal Indian city region (use Chennai-area coordinates): 4 suppliers/warehouses with inventory,
   6 vehicles, 8 relief requests, a road graph (~30 nodes with edges as lat/lng pairs) and a weather timeline (rainfall mm/hr per zone per tick).
   Deterministic (seeded RNG in `lib/rng.ts`), no Math.random in logic.
4. `agents/` — each a pure, deterministic module with a small typed interface and returning AgentEvent[] alongside results:
   - `weatherSentinel.ts`: rainfall/alert readings -> HazardZone[] (threshold -> severity). Phrase in events: "monitoring weather conditions".
   - `fleetTracker.ts`: advance vehicles along their route per tick; mark `blocked` if next segment enters a hazard. "tracking vehicle locations".
   - `supplyScout.ts`: for a request, find suppliers that can fill items, ranked by distance, supports partial fills. "identified available supplies".
   - `routePlanner.ts`: A* over the road graph with hazard edges removed (edge cost = km, severity buffer); returns Route with avoidedHazardIds; returns null if unreachable. "safe delivery route".
   - `needsAssessor.ts`: priority score = f(peopleAffected, medical items, minutes waiting); stable sort.
   - `ruleCoordinator.ts`: the rule-based fallback dispatcher: takes state, assigns highest-priority requests to the nearest idle vehicle with capacity + supplier + safe route, produces orders and decision events with a human-readable reason. (Gemini coordinator comes in Phase 2 and will reuse this as fallback.)
5. `sim/engine.ts` — `createSimulation(seed)` returning `{ state, tick(), escalateStorm(), addRequest(input) }` wiring the agents together; state is immutable-per-tick snapshot.
6. Routes: `GET /api/state` (current snapshot), `POST /api/sim/tick`, `POST /api/sim/escalate`, `POST /api/requests` (zod-validated body; 400 with field errors on bad input). Keep app.ts thin: put routers in `routes/`.

## Tests in `server/test/` (vitest)

- geo: known point-in-polygon cases, segment crossing, haversine Chennai->Bengaluru ≈ 290 km ±10.
- one file per agent with meaningful cases (e.g. route planner avoids a hazard that blocks the direct path; returns null when fully cut off;
  supply scout partial fill; needs assessor ordering; weather thresholds; fleet blocked when entering hazard).
- engine: same seed => identical state after N ticks; escalateStorm creates more/greater hazards and triggers re-routing.
- api: validation rejects bad request bodies; /api/state shape.

Finish by running `npm run lint`, `npm test`, `npm run build` (these work offline) and fix until all pass. Final message: files created, test counts, exact pass/fail of each command, and any packages you wanted but could not install.
