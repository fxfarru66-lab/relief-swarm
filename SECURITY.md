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

Supported version: the latest commit on `main`.
