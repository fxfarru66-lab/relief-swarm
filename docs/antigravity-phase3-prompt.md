# Antigravity prompt — Phase 3 frontend (paste everything below the line into Antigravity, Planning Mode)

---

You are building the frontend of ReliefSwarm in this repo (`E:\relief-swarm`). Before planning, read in this order:
`AGENTS.md` (hard rules + 7 scoring parameters), `docs/PLAN.md`, `docs/tasks-phase3.md` (data, layout, accessibility and test
requirements — all still apply), and the design reference `design/inbox/molten-ink/` (MIT, by Kedhareswer Naidu).

Rules: work only in `client/`. Do not create git branches, do not commit, do not run `npm install` (all packages are installed:
react, three (r158), @vis.gl/react-google-maps, vitest, @testing-library/react, vitest-axe, vitest-canvas-mock). Do NOT add Tailwind —
the reference does not need it. Never copy anything from `design/` at runtime; port the code into `client/src/`.

## Design direction: "Molten Ink" → "Hazard Ink"

Port the Molten Ink one-page template as our landing + command centre. Its hot-yellow-and-black palette is hazard signage — keep it.
Keep the WebGL metaball ink renderer (it is the wow factor) but give every section our content:

| Molten Ink section                                  | ReliefSwarm version                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loader (dot → X → yellow flood)                     | Keep, but max **1.2 s**, skipped entirely under `prefers-reduced-motion`, skippable with any key/click, and the page content must be in the DOM (not blocked) while it plays. Use the existing `skipLoader` prop on repeat visits (sessionStorage, wrapped in try/catch).                                                                                                                                                                                        |
| Hero wordmark + script word                         | Wordmark **"ReliefSwarm"**, script word **"live"**. The `<h1>` accessible name must be the full title "ReliefSwarm — Autonomous Emergency Response & Supply Chain Logistics Swarm". Tagline paraphrases the problem statement. Ink-following-pointer effect stays (decorative, `aria-hidden`).                                                                                                                                                                   |
| Floating gadget image                               | **Already built — do not rebuild.** Use `<GlobeHero />` (or `<Globe markers focus />`) from `client/src/components/globe/`: a realistic three.js Earth (GetLayers Dot Globe) with live flood-zone (red) and warehouse (teal) markers from `/api/state`, which flies to Chennai when the visitor scrolls past the hero or presses the button. Restyle its wrapper/copy only; **never edit `components/globe/dot-globe/`** (vendored engine). Keep it lazy-loaded. |
| Showreel panel that grows to full bleed on scroll   | **This is the command centre**: the inset card grows into the live dashboard from `tasks-phase3.md` (integration chips, KPI tiles, operations map, Swarm Feed, fleet/request tables, new-request form). The scroll effect is decoration only — the dashboard must be fully usable without scrolling tricks and by keyboard.                                                                                                                                      |
| Manifesto lines rising under the curved yellow edge | The **problem statement**, line by line: "Floods cut roads." / "Supplies sit in the wrong warehouse." / "ReliefSwarm's agents monitor weather conditions and vehicle locations," / "identify available supplies, plan safe delivery routes," / "and autonomously coordinate relief orders and deliveries."                                                                                                                                                       |
| Work grid: 12 gadgets with liquid-reveal tiles      | **12 tiles = 6 agents + 6 Google services.** Agents: Weather Sentinel, Fleet Tracker, Supply Scout, Route Planner, Needs Assessor, Coordinator (each tile: inline SVG icon, name, the problem-statement phrase it fulfils). Services: Gemini, Maps JavaScript, Routes API, Weather API, Firestore, Cloud Run (each: one line on what it does here). Tiles are `<article>`s with real text, not image-only; remove the dead `#work-n` links.                      |
| Footer sign-off + glove                             | Sign-off **"Start the swarm"** as a real `<button>` that starts the live scenario and scrolls to the command centre. Replace the hot-linked glove image with an inline SVG relief truck or drop it. Footer text: "Built with Gemini, Google Maps Platform, Cloud Run and Firestore · PromptWars". Remove the author's email entirely.                                                                                                                            |

## Mandatory fixes to the reference (do all of them)

1. **No hot-linked assets.** Remove every `SITE + "...webp"` URL (they load from the author's site; if it goes down our demo breaks,
   and helmet's CSP blocks them anyway). Use inline SVG, CSS, or the globe.
2. **Fonts:** self-host is not possible offline, so use a system font stack (`Inter Tight` → `system-ui, sans-serif`; script → `"Segoe Script", cursive`).
   Remove the Google Fonts `<link>` injection.
3. **Split the 966-line file** into modules: `client/src/fx/metaball.ts` (WebGL renderer, framework-free), `fx/loaderShader.ts`,
   `components/hero/`, `components/command-centre/`, `components/agents-grid/`, `components/footer/`, `styles/hazard-ink.css`
   (move the inline CSS string into a real stylesheet using our `tokens.css` variables). Keep each file small and typed (TS strict, no `any`).
4. **Performance:** one shared `requestAnimationFrame` loop; pause all canvas work when off-screen (IntersectionObserver) and when the tab
   is hidden; cap devicePixelRatio at 2; lazy-load the globe and map chunks. Report the gzip size of the main chunk (target < 120 KB).
5. **Accessibility:** contrast ≥ 4.5:1 for all text (black on hazard-yellow is fine; check grey text), visible focus rings, skip link to
   `#command-centre`, every canvas `aria-hidden`, the map has a "Show as table" toggle, the feed is `aria-live="polite"` for decisions/warnings only.
6. **No pointer-only features:** anything the pointer reveals must also be visible/accessible without a pointer (touch, keyboard).

## Done when

Everything in `docs/tasks-phase3.md` "Tests" passes, plus a test that the page renders with reduced motion and no WebGL
(static fallbacks, no loader). Run `npm run lint`, `npm test`, `npm run build`, fix until all pass, and report: files created,
test counts, exact result of each command, and main-chunk gzip size.
