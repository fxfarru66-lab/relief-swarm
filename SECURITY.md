# Security policy

## Reporting a vulnerability

Please report security issues privately through
[GitHub security advisories](https://github.com/fxfarru66-lab/relief-swarm/security/advisories/new).
Do not open a public issue. You will get a reply within 72 hours.

## What the app does to stay safe

| Layer     | Control                                                                                                                                        | Where                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Transport | HSTS (2 years, preload), `upgrade-insecure-requests`                                                                                           | `server/src/app.ts`, `vercel.json`                                                          |
| Browser   | Strict CSP (`object-src 'none'`, no inline script), COOP/CORP same-origin, `Permissions-Policy` denying camera, mic, payment, USB, geolocation | `server/src/app.ts`, `vercel.json`                                                          |
| Input     | Every body and command validated with zod; free text stripped of HTML and control characters; 100 kB body limit                                | `server/src/domain/types.ts`, `server/src/security/sanitize.ts`, `server/src/routes/api.ts` |
| Abuse     | 120 requests/min per IP on `/api`, 10/min on the Gemini briefing                                                                               | `server/src/app.ts`, `server/src/routes/api.ts`                                             |
| Secrets   | Keys only in server environment variables or Secret Manager; never sent to the browser; redacted from logs and API responses                   | `server/src/config.ts`, `server/src/security/redactor.ts`                                   |
| AI        | Gemini receives server-computed facts only, never user notes (no prompt injection path); its JSON is schema-checked before use                 | `server/src/agents/briefing.ts`                                                             |
| Runtime   | Non-root `node` user in a minimal Alpine image with a health check                                                                             | `Dockerfile`                                                                                |

| Abuse | 120 requests a minute per client on `/api`, 30 on commands, 10 on Gemini briefings; at most 500 open relief requests; 50 live streams, 5 per client | `server/src/lib/rateLimit.ts`, `server/src/routes/` |

**Telemetry:** `POST /api/vehicles/:id/location` checks an `X-Telemetry-Key` header in constant time when `TELEMETRY_KEY` is set. In the public demo it is left open, so judges can try it; fixes are still validated, rate-limited, accepted only for parked trucks and only on the road network.

**Why `style-src` allows `'unsafe-inline'`:** React sets `style` attributes for the live map overlays and the ink animation, and the map libraries inject their own styles. Inline styles cannot run code, and scripts stay locked to `'self'` (plus the Google Maps loader) with no inline script at all, which is the part of CSP that stops XSS.

Supported version: the latest commit on `main`.
