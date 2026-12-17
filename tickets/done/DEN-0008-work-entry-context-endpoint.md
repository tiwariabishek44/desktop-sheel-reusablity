# DEN-0008 — Load Work Entry context in one request

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS / System |
| Priority | High |
| Created | 2026-10-28 |
| Updated | 2026-10-28 |

## Problem

Opening an open or in-progress case first fetches the case, then patient, ledger, odontogram, lab suppliers, periodontal chart, canal measurements, and follow-ups through separate Worker requests. The serial groups and repeated browser-to-Worker round trips keep the loading overlay visible for several seconds.

## Desired outcome

Work Entry loads the authorized case startup context from one tenant-authenticated, read-only Worker request. Existing role restrictions and case/patient scoping remain enforced. Open and in-progress cases use the same context contract.

## Scope

- Add a dedicated `GET /v1/chief-complaints/{id}/work-entry/context` Worker route that composes existing tenant-scoped read services.
- Include patient core, case, charts, and worklist context; omit ledger and lab suppliers unless the resolved role has the corresponding capability.
- Wire the Browser Edition Work Entry loader to consume the aggregate response instead of fanning out those reads.
- Preserve the separate atomic `POST /v1/work-entry/commit` write path.
- Verify locally and deploy the Worker to Cloudflare staging without relying on GitHub Actions.

## Out of scope

- Changing Work Entry save/commit semantics.
- Changing the Patient Record image-history feature.
- Production deployment, schema migration, or clinic data changes.

## Acceptance criteria

- [x] Start Work and Continue use one context GET and populate the same required state as before.
- [x] The Worker requires `work_entry.access` and keeps tenant and patient authorization on all reads.
- [x] Ledger and lab supplier data are returned only to roles authorized for those areas; unavailable optional data is represented as empty/null.
- [x] The endpoint is read-only and does not alter the atomic save endpoint.
- [ ] Worker checks pass and staging health plus an authenticated staging context request succeed.
- [x] Browser bundle is rebuilt with the new context client and its existing catalog grant.

## Impact and dependencies

- Frontend: Browser Edition Work Entry source and bundle.
- Backend/API: Platform Worker Work Entry route; no database migration.
- Data/migrations: None.
- Authorization/security: Reuse resolved clinic actor and role capabilities; no broadening of access.
- Operations/deployment: Cloudflare staging Worker deployment; GitHub Actions quota unavailable, so use a reviewed local deploy path.
- Documentation: Ticket and release evidence.
- Dependencies or decisions: Existing read services for case, patient, charts, ledger, suppliers, and follow-ups.

## Implementation plan

1. [x] Compose the context in the Worker from existing read services and enforce optional capability gates.
2. [x] Add route authorization/response tests and typecheck the Worker.
3. [x] Add the endpoint to the Browser Edition catalog and replace the startup fan-out with a typed context read.
4. [x] Build the Browser Work Entry bundle and run focused repository checks.
5. [x] Deploy the Worker to Cloudflare staging and verify health, route enforcement, and authenticated Browser acceptance.

## Verification

Local verification passed on 2026-10-28:

- Platform Worker focused route tests: 2 files, 167 tests passed.
- Platform Worker TypeScript check: passed.
- Browser Work Entry package and app-runtime contract tests: 27 tests passed.
- Browser Work Entry 1.0.2 bundle: rebuilt successfully (603,831 JS bytes; 99,534 CSS bytes).
- `git diff --check`: passed in both repositories.
- Full SaaS preflight passed: typecheck, lint, 56 clinic-web tests, 455 Worker tests, and staging-flavor build.
- Wrangler 4.140.0 generated the full staging binding manifest using a read-only Control D1 query (10 active tenant bindings); the Worker dry run passed. No migration was pending or applied.
- GitHub Actions are disabled. Existing run `40531078106` has no jobs; GitHub rejected normal and force cancellation with HTTP 409, so the staging Worker was deployed through the local Wrangler login. The stale run is inert while Actions remain disabled.
- Staging Worker version `8e49b3ae-f866-4dc7-ab4c-80c57c57c03f` deployed on 2026-10-28; `/health` returned `ok` for `cloudfare-staging`.
- The new context route returned `401 clinic_auth_required` without credentials, confirming route registration and auth enforcement.
- Firebase sign-in with the supplied staging identity succeeded. A read-only Control D1 check confirmed its Firebase UID matches the enabled, linked clinic-user row and that the tenant/database are active with a verified schema; no identity repair was needed or made.
- The first authenticated check used Python `urllib`; Cloudflare returned Error 1010 (`browser_signature_banned`) for that test client. This was not a clinic-account denial. We did not retry that client.
- Authenticated staging acceptance then passed in the isolated Browser app at `http://localhost:3003`: `/v1/me`, `/v1/work-entry/cases`, and the new `/v1/chief-complaints/{id}/work-entry/context` returned `200`; Work Entry opened the case. The browser made one context GET for case startup, with no separate patient/chart startup fan-out. No clinical write endpoint was called, and no account mapping was changed.

## Delivery record

- Code status: Implemented, deployed, and authenticated staging acceptance passed
- Commits: `fa3a5fc` (feature)
- Pull request: None
- Staging: Deployed Worker version `8e49b3ae-f866-4dc7-ab4c-80c57c57c03f`; health and authenticated Browser acceptance passed.
- Production: Not deployed

## Status history

- 2026-10-28 — In Progress: user authorized the context endpoint, Browser wiring, and staging Worker deployment.
- 2026-10-28 — Verification: implementation and local checks are complete; staging deployment and acceptance are pending.
- 2026-10-28 — Done: authenticated Browser acceptance passed. The earlier Python `urllib` Error 1010 was a test-client restriction; Firebase clinic identity was already correctly linked. No account or clinical data was changed.

## Remaining work

- None for this ticket. Production deployment remains out of scope.
