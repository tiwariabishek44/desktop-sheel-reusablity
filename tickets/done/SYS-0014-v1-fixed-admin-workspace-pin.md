# SYS-0014 — V1 fixed Admin workspace PIN

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Security / Feature |
| Owner | System |
| Priority | High |
| Created | 2026-10-26 |
| Updated | 2026-10-26 |

## Problem

The first workspace-switch release asks an Admin to create a custom PIN before
leaving Admin. The V1 product decision is to use the fixed four-digit PIN
`9876`; user-created PIN configuration is deferred to V2.

## Desired outcome

An Admin can switch to Doctor or Reception without PIN setup and must enter
`9876` to return to Admin. Doctor and Reception accounts remain unable to enter
Admin, regardless of PIN input. The Worker remains the authority for role
changes and PIN verification.

## Scope

- Replace the Worker custom-PIN setup and verification contract with fixed V1 PIN verification.
- Retain five-attempt / fifteen-minute lockout behavior.
- Remove the PIN setup endpoint and configured-state field from `/v1/me`.
- Update the Dental OS M15 session, dialog, and test fixtures for the fixed PIN flow.
- Update the SaaS backend and OS documentation, verify both repositories, push the backend staging branch, and deploy to Cloudflare staging.

## Out of scope

- Admin-created/custom PIN setup, deferred to V2.
- SaaS web workspace-switch UI, to be handled as a client follow-up.
- Production deployment or changes to production data.
- Removal of the already-deployed legacy PIN table; its attempt counters continue to support lockout and old verifier columns are ignored.

## Acceptance criteria

- [x] Admin can switch away without configuring a PIN.
- [x] The Worker accepts only `9876` when an Admin account returns to Admin.
- [x] Five incorrect attempts trigger a fifteen-minute lockout, after which the attempt count resets.
- [x] Doctor and Reception accounts cannot enter Admin even if they submit `9876`.
- [x] The OS prompts for the PIN only when returning to Admin and no longer exposes PIN setup.
- [x] No client-side persisted PIN or role authority is introduced.
- [x] Relevant backend and OS docs and tests are updated; staging deployment evidence is recorded below.

## Impact and dependencies

- Frontend: Dental OS M15; SaaS web switching UI remains a follow-up.
- Backend/API: `/v1/clinic/workspace-role` remains; `/v1/clinic/workspace-pin` and `/v1/me.workspacePinConfigured` are removed.
- Data/migrations: Reuse Control D1 lockout counters in the existing workspace-PIN table; no schema migration is required.
- Authorization/security: Account role and Worker authorization remain authoritative; V1 PIN value is fixed.
- Operations/deployment: Push to `cloudfare-staging` and deploy the staging Worker; production remains untouched.
- Documentation: Update role switching and secret configuration policy.
- Dependencies or decisions: User selected fixed `9876` for V1 and Admin-created PIN setup for V2.

## Implementation plan

1. [x] Record the V1 fixed-PIN decision and begin implementation.
2. [x] Update Worker service, route, session response and tests.
3. [x] Update Dental OS UI, session client, fixtures and tests.
4. [x] Run required backend and OS checks and inspect the implementation.
5. [x] Commit and push the staging backend change, then verify the staging deployment.
6. [x] Commit and push the OS change to the M15 branch.

## Verification

Local verification passed:

- `npm run check --workspace @dentmitra/platform-worker` — pass.
- `npm test` — 56 clinic-web tests and 449 Worker tests passed.
- `npm run typecheck`, `npm run lint`, and `npm run build:local` — pass.
- Dental OS `npm run build` — pass; serial `npm test -- --maxWorkers=1 --no-file-parallelism` — 524 tests passed; focused identity test — 26 passed; private `npm run test:identity` — 62 checks passed.
- Backend commit `e802b6ac4d651f1708f4331eb2a67729afa3c8b1` is pushed to `cloudfare-staging`; Cloudflare deploy workflow [40268063042](https://github.com/Business-It-Partners/dental-saas/actions/runs/40268063042) succeeded.
- Staging `GET /health` returned 200 with `environment: cloudfare-staging`; unauthenticated `GET /v1/me` returned the expected 401. No clinic credentials were available for an authenticated live role-switch check.
- OS runtime commit `5faca65ccfe2d47db4537ecf1957b8bd84e75207` and documentation commit `61a0c556e22428419228b091cf0b3975c3efcaa1` are pushed to `codex/milestone-15`.

## Delivery record

- Code status: Done for approved V1 scope
- Commits: SaaS `e802b6a` (staging backend); OS `5faca65c` (runtime), `61a0c556` (M15 evidence/docs)
- Pull request:
- Staging: Deployed and health/unauthenticated HTTP checks passed; authenticated live role switch not exercised
- Production: Not requested / Not deployed

## Status history

- 2026-10-26 — In Progress: user directed V1 to use fixed PIN `9876`; Admin-created PIN setup is deferred to V2.
- 2026-10-26 — Verification: Worker and OS changes pass local checks; awaiting staging deployment and OS branch publication.
- 2026-10-26 — Done: backend deployment and staging HTTP checks passed; OS M15 runtime and evidence commits were pushed. Production unchanged.

## Remaining work

- SaaS web workspace-switch UI remains a separate follow-up outside this ticket's approved V1 scope.
