# SYS-0021 — Add a platform-admin session verification endpoint

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Feature |
| Owner | System |
| Priority | High |
| Created | 2026-11-09 |
| Updated | 2026-11-09 |

## Problem

Sphiron Tech OS authenticates the Super Admin workspace with Firebase and needs the production Worker to confirm that the identity is an enabled platform administrator. Existing `/v1/platform/*` routes enforce this check but return business data rather than a minimal session summary.

## Desired outcome

The platform Worker exposes a protected, read-only endpoint that confirms the current Firebase identity is an enabled platform administrator and returns only a safe operator summary with the fixed `platform_admin` role.

## Scope

- Add `GET /v1/platform/session` behind the existing `platformActor` authorization path.
- Return the verified Firebase UID and platform-admin display name with the fixed `platform_admin` role.
- Keep local development actor behavior limited to Worker development mode.
- Add route-contract and authorization-response coverage.
- Document the endpoint and its authorization behavior.
- Deploy through the protected production backend workflow and verify the live API.

## Out of scope

- Changing Firebase sign-in, platform-admin membership management, or other platform endpoints.
- Clinic-user authentication or authorization.
- Database migrations for this endpoint or changes to production identity records.
- Changing Sphiron OS client behavior.

## Acceptance criteria

- [x] Missing/invalid authentication is rejected; the route preserves the shared `platformActor` 401 and 403 authorization denials.
- [x] A disabled or non-admin Firebase account cannot obtain the session response.
- [x] The response contains only the verified actor UID, display name, and fixed platform role.
- [x] The endpoint contract and authorization behavior are documented; the endpoint itself requires no database migration.
- [x] The production Worker deployment completed and the production health endpoint reports `ok`.
- [ ] Confirm sign-in from Sphiron OS using an enabled production Super Admin account.

## Impact and dependencies

- Frontend: Sphiron Accounts consumes the response through its Electron main-process provider.
- Backend/API: Adds one read-only platform route using the existing platform actor guard.
- Data/migrations: The endpoint adds none. The production release workflow also applied an existing additive Control D1 migration already present in the production branch.
- Authorization/security: Uses `platformActor`; no client-supplied role or UID is trusted.
- Operations/deployment: Production deployed through the protected production workflow. Staging was skipped at the user's explicit direction.
- Documentation: Update platform auth contract documentation.
- Dependencies or decisions: The user explicitly authorized direct production deployment without staging.

## Implementation plan

1. Add the read-only route behind `platformActor` and return verified `PlatformActor` fields.
2. Add focused response and authorization coverage; update the auth contract.
3. Deploy through the protected production workflow and verify the live API and Sphiron OS login.

## Verification

Staging/source verification recorded on 2026-11-09:

- `npm run check --workspace @dentmitra/platform-worker` passed.
- Source review confirmed the route runs only after `platformActor`.
- No runtime request was made against staging and the Worker was not deployed to staging.

Production verification recorded on 2026-11-09:

- Local production-branch checks passed: `npm run typecheck`, `npm run lint`, `npm test` (clinic web: 34 files / 107 tests; platform Worker: 52 files / 459 tests), and `npm run build:production` (66 allowlisted Browser Edition files).
- No password or authenticated user token was used.
- Workflow run [42603814586](https://github.com/Business-It-Partners/dental-saas/actions/runs/42603814586) completed successfully for commit `4cc74a806dbe8db6475b5049cc65609dd8b912b9`.
- `GET /health` returned HTTP 200 with `environment: production` and `status: ok`.
- Unauthenticated `GET /v1/platform/session` returned HTTP 401 with `platform_auth_required`.
- A positive authenticated session response and the Sphiron OS login have not yet been verified.

## Delivery record

- Code status: Deployed; awaiting user sign-in confirmation
- Commits: `4cc74a806dbe8db6475b5049cc65609dd8b912b9`
- Pull request: None; pushed directly to the production branch as explicitly requested
- Staging: Not deployed; production deployment was authorized directly
- Production: Deployed successfully in workflow run `42603814586`

## Status history

- 2026-11-09 — In Progress: user authorized production-branch implementation, push, and backend deployment.
- 2026-11-09 — Verification: user explicitly waived staging and directed direct production deployment; production workflow completed successfully.

## Remaining work

Confirm an authenticated session response by signing in through Sphiron OS with an enabled production Super Admin account.
