# SYS-0012 — Enable Store access for every clinic role

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | System |
| Priority | Medium |
| Created | 2026-10-25 |
| Updated | 2026-10-25 |

## Problem

The staging Dental OS Store policy currently permits install/uninstall actions only for clinic administrators. That prevents doctors and receptionists from managing the apps assigned to their roles.

## Desired outcome

Every authenticated, enabled clinic role can use the Store policy. The Dental OS client remains responsible for showing and managing only apps allowed by the signed-in user's role and capabilities. Clinic business API authorization remains enforced by the Worker.

## Scope

- Permit `admin`, `doctor`, and `reception` actors to pass the staging Store install policy.
- Keep unauthenticated/unauthorized actors denied and unknown roles fail closed.
- Clarify the boundary in the staging distribution operations document.
- Deploy this Worker-only change to `cloudfare-staging` using its existing workflow.

## Out of scope

- Production, database migrations, app bundle changes, and Dental OS client changes.
- Third-party publishing or a public extension system.
- Changing role capabilities for SaaS business APIs.

## Acceptance criteria

- [x] Authenticated `admin`, `doctor`, and `reception` actors receive `canInstall: true` in staging.
- [x] An unexpected actor role receives `canInstall: false`; authentication failures remain denied.
- [x] The documentation states that per-app role/capability filtering is the Dental OS client's responsibility and that Worker business authorization remains authoritative.
- [x] Relevant Worker typecheck and route tests pass; the staging deployment workflow succeeds and the deployed Worker health endpoint reports `cloudfare-staging` / `ok`.
- [x] No database migration or production change occurs.

## Impact and dependencies

- Frontend: None.
- Backend/API: Staging-only install-policy response.
- Data/migrations: None.
- Authorization/security: All valid clinic roles may manage Store actions; the OS client filters per-app eligibility, and Worker business APIs continue enforcing capabilities.
- Operations/deployment: Existing `cloudfare-staging` Worker workflow.
- Documentation: Update `docs/operations/dental-os-staging-distribution.md`.
- Dependencies or decisions: The user confirmed install and uninstall availability should follow each role, without an admin-only restriction.

## Implementation plan

Update the role allowlist in the staging-only `/v1/dental-os/install-policy` response, add route contract coverage for valid and unexpected roles, update the distribution boundary documentation, then push the reviewed commit to `cloudfare-staging` to trigger its normal deployment workflow.

## Verification

- `npm run check --workspace=@dentmitra/platform-worker` — passed.
- `npm test --workspace=@dentmitra/platform-worker -- test/route-contract/dentalOs.test.ts` — passed, 19 tests.
- `npm test --workspace=@dentmitra/platform-worker` — passed, 50 files / 442 tests.
- `git diff --check` — passed.
- GitHub staging deployment — [run 40197558564](https://github.com/Business-It-Partners/dental-saas/actions/runs/40197558564), succeeded on commit `8e22ca75e6730cbd497894105f1b8177f946c5af`; CI typecheck and all Worker tests passed.
- Workflow migration step reported `No migrations to apply!`.
- Live `/health` returned `{"service":"sajilo-dental-platform-api","environment":"cloudfare-staging","status":"ok"}`.

## Delivery record

- Code status: Deployed to staging
- Commits: `8e22ca75e6730cbd497894105f1b8177f946c5af`
- Pull request:
- Staging: Deployed and health-checked — run 40197558564.
- Production: Not requested / Not deployed

## Status history

- 2026-10-25 — Ready: user authorized role-based Store access and staging deployment.
- 2026-10-25 — In Progress: implementation started on a worktree based on `origin/cloudfare-staging`.
- 2026-10-25 — Verification: implementation and local Worker checks passed; staging deployment and health check remain.
- 2026-10-25 — Done: workflow 40197558564 deployed the Worker successfully; no D1 migrations were pending and live staging health returned `ok`.

## Remaining work

None.
