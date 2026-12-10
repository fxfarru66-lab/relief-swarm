# Codex task (small): tests for the globe helpers

Read AGENTS.md. Work only in `client/src/components/globe/`. No installs, no branches, no commits. Keep it short.

Add `client/src/components/globe/markers.test.ts` and `GlobeHero.test.tsx` (vitest + @testing-library/react, jsdom, offline):
1. `centroid` — square polygon returns its centre; empty polygon throws.
2. `markersFromState` — hazards become `kind: 'hazard'` at their centroid with severity; suppliers become `kind: 'warehouse'`.
3. `markerRadius` — hazard radius grows with severity; warehouse fixed.
4. `describeMarkers` — singular/plural wording ("1 active flood zone and 2 relief warehouses marked").
5. `supportsWebGL` — returns false in jsdom.
6. `GlobeHero` — with fetch mocked to return a snapshot (1 hazard, 1 supplier): renders the accessible fallback (jsdom has no WebGL) whose label mentions the counts; clicking "Fly to the affected area" changes the status text to mention Chennai and the button to "Back to global view". Mock fetch with a fresh Response per call.

Run `npm run lint` and `npm test -w client`; fix until green. Final message: test count and pass/fail only.
