# OPS-0021 — Allow Firebase app domains for staging API access

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security |
| Owner | Operations |
| Priority | High |
| Created | 2026-11-01 |
| Updated | 2026-11-01 |

## Problem

The clinic staging UI is opened at `https://cloudfare-dental-saas-staging.firebaseapp.com`, but the staging Worker allowlist contains only the corresponding `.web.app` origin. The browser's API requests therefore fail CORS checks and the UI reports that the clinic service is unavailable. The Worker health endpoint itself is healthy, and both the hosted runtime config and Worker identify the intended staging Firebase project/environment.

## Desired outcome

The staging clinic and Super Admin Firebase Hosting domains can call the staging Worker from either Firebase-provided hostname, while unlisted origins remain denied and production remains unchanged.

## Scope

- Add the exact `.firebaseapp.com` origins corresponding to the two staging Firebase Hosting sites to the staging Worker `ALLOWED_ORIGINS`.
- Verify both approved Firebase aliases and an unlisted origin after the staging Worker release.

## Out of scope

- Production Worker or Firebase configuration.
- Wildcard CORS, authentication changes, account changes, or D1/data migrations.
- Hosting deployment or frontend code changes.

## Acceptance criteria

- [x] Staging Worker source config includes the exact Firebase `.firebaseapp.com` origins and no wildcard.
- [x] Live evidence identifies the missing CORS header for `.firebaseapp.com`, and the existing `.web.app` origin receives the expected header.
- [x] After staging Worker deployment, preflight and `/health` responses include the exact allowed origin for each Firebase domain.
- [x] An unlisted origin remains without `Access-Control-Allow-Origin`; staging health remains `ok` and production is untouched.

## Impact and dependencies

- Frontend: No change.
- Backend/API: Staging Worker allowlist only.
- Data/migrations: None; staging D1 reports no pending migrations.
- Authorization/security: Adds only the exact Firebase Hosting aliases; API authentication remains unchanged.
- Operations/deployment: Staging Worker deployment authorized by the user on 2026-11-01 and executed through Wrangler CLI because repository Actions quota was exhausted and Actions were disabled.
- Documentation: This ticket records root cause and acceptance evidence.
- Dependencies or decisions: User requested investigation and fix on 2026-11-01; hosted URL and staging Firebase project were verified read-only.

## Implementation plan

1. Add the two exact `.firebaseapp.com` staging origins beside their `.web.app` aliases in `apps/platform-worker/wrangler.jsonc`.
2. Parse and inspect staging config, confirming exact origins and no wildcard.
3. Query the current tenant binding manifest read-only, generate the deployment config, run the Worker source check, and deploy via Wrangler CLI; verify allowed and denied origins plus health.

## Verification

- Live `OPTIONS /v1/me` from `https://cloudfare-dental-saas-staging.firebaseapp.com` returned `204` without `Access-Control-Allow-Origin`; the same request from the `.web.app` alias returned `204` with its exact origin. (2026-11-01)
- Live `/health` returned `200` and `{"service":"sajilo-dental-platform-api","environment":"cloudfare-staging","status":"ok"}` from both origins, but only the `.web.app` response included the matching CORS header. (2026-11-01)
- Staging Worker config parse and exact-origin assertion passed; `npm run check` passed.
- Staging D1 migration list reported no pending migrations. The read-only active-tenant query returned 10 clinic database bindings; the generated deploy config retained `CONTROL_DB`, all 10 clinic D1 bindings, and all configured R2 buckets.
- Wrangler CLI deployed staging Worker version `674970bd-0c21-48b2-af83-3d71c8e45fc8` on 2026-11-01. No D1 migration or data write was performed.
- Live `OPTIONS /v1/me` and `GET /health` from `https://cloudfare-dental-saas-staging.firebaseapp.com` returned 204/200 with the exact matching `Access-Control-Allow-Origin`; `/health` reported `cloudfare-staging` / `ok`.
- The existing `.web.app` clinic alias and Super Admin `.firebaseapp.com` alias also returned matching CORS headers. Unauthenticated `/v1/me` from the clinic alias returned the expected 401 `clinic_auth_required` with CORS headers. `https://unlisted.example` received no `Access-Control-Allow-Origin` on preflight or health.
- GitHub Actions remains disabled because of quota; the staging workflow's previous manually disabled state was restored after the CLI release. Production was not touched.

## Delivery record

- Code status: Fix deployed and live CORS verification passed
- Commits: `4ac152e` — fix(staging): allow Firebase app hosting origins
- Pull request: Direct staging-branch update authorized for this fix
- Staging: Worker version `674970bd-0c21-48b2-af83-3d71c8e45fc8` is live
- Production: Not requested / Not deployed

## Status history

- 2026-11-01 — Proposed: recorded the hosted staging CORS failure and bounded fix.
- 2026-11-01 — Ready: user explicitly requested investigation and implementation of the staging fix.
- 2026-11-01 — In Progress: user explicitly instructed deployment to fix the hosted staging service; exact-origin configuration was released via Wrangler CLI.
- 2026-11-01 — Done: verified matching CORS for both Firebase domains, denied an unlisted origin, and confirmed staging health.

## Remaining work

Reload the hosted staging clinic page so it retries the API request with the corrected CORS response. No further server-side change is pending.
