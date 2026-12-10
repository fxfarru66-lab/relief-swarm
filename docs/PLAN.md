# ReliefSwarm — Build Plan

## Goal

Win PromptWars: top automated score on 7 parameters (alignment weighted most) + a live,
memorable Cloud Run demo. Two attempts; latest score counts — attempt 2 only after fixing feedback.

## Demo story

Seeded scenario: monsoon flood hits a city region. Weather Sentinel raises hazard zones as rainfall
climbs → roads inside them are blocked → Route Planner re-routes trucks → Supply Scout reallocates
stock from the nearest safe warehouse → Coordinator (Gemini) dispatches and explains each decision.
All agent messages stream into a live "Swarm Feed".

## Agents

| Agent            | Job (problem-statement phrase)               | Core logic                                                             |
| ---------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| Weather Sentinel | monitors weather conditions                  | rainfall/alerts → hazard polygons + severity                           |
| Fleet Tracker    | monitors vehicle locations                   | simulated GPS ticks, status, capacity                                  |
| Supply Scout     | identifies available supplies                | supplier inventory search by item + distance                           |
| Route Planner    | determines safe delivery routes              | Routes API alternatives, reject any crossing hazards; grid A* fallback |
| Needs Assessor   | prioritises relief requests                  | urgency × people affected × time waiting                               |
| Coordinator      | autonomously coordinates orders & deliveries | Gemini function-calling over the agents; rule fallback                 |

## UI (dark emergency control room)

- Hero: realistic three.js Earth (GetLayers Dot Globe, `client/src/components/globe`) that flies to Chennai on scroll, pulsing flood-zone markers. Reduced-motion → still; no WebGL → accessible fallback.
- Command centre: map (Google Maps JS) with vehicles, hazards, safe routes; Swarm Feed (aria-live);
  Orders panel; Supplies panel; KPI tiles (people served, ETA, trucks active, routes avoided).
- Every visual has an accessible table equivalent. Controls: "Start scenario", "Escalate storm", "Add relief request".

## Phases & owners

| #   | Phase                                                                                  | Builder        | Reviewer | Done when                                                |
| --- | -------------------------------------------------------------------------------------- | -------------- | -------- | -------------------------------------------------------- |
| 0   | Scaffold: workspaces, TS, lint, vitest, Express health route, Dockerfile, hello deploy | Codex          | Claude   | `lint/test/build` green, `/api/health` live on Cloud Run |
| 1   | Domain + seed scenario + 5 deterministic agents + tests                                | Codex          | Claude   | ≥1 test per agent, geo tests                             |
| 2   | Coordinator (Gemini) + services adapters + SSE stream + Firestore                      | Codex          | Claude   | mocked tests, fallback works with no key                 |
| 3   | Frontend: theme, hero, command centre, tables, feed                                    | Codex          | Claude   | axe test clean, keyboard pass                            |
| 4   | Hardening: security middleware, README, size/branch check                              | Claude + Codex | —        | checklist below all ticked                               |
| 5   | Deploy → Attempt 1 → fix weakest → Attempt 2 → LinkedIn post                           | You            | Claude   | —                                                        |

## Pre-submission checklist

- [ ] Public repo, only `main`, link ends in `.git`, repo < 10 MB (`git count-objects -vH`)
- [ ] No secrets in history; `.env.example` present
- [ ] `npm run lint && npm test && npm run build` green
- [ ] Cloud Run URL public, works in incognito, survives restart
- [ ] README: problem statement, feature↔phrase table, architecture, Google services, how to run/test
- [ ] LinkedIn post: problem statement name, how it solves it, what it was built with, public

## Prerequisites (you)

- Install Google Cloud SDK (`gcloud`) and log in; create/choose a GCP project with billing.
- Enable: Cloud Run, Artifact Registry, Cloud Build, Secret Manager, Firestore, Vertex AI (or AI Studio key),
  Maps JavaScript API, Routes API, Weather API.
- Create the public GitHub repo `relief-swarm` (empty, no README) when ready to push.
