# SYS-0013 — Session-scoped clinic workspace role switch

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Security / Feature |
| Owner | System |
| Priority | High |
| Created | 2026-10-26 |
| Updated | 2026-10-26 |

## Problem

Clinics use the existing Admin, Doctor, and Reception login accounts on shared
workstations. The current Worker binds every request to the clinic role stored
for the Firebase identity, so a client cannot switch its active workspace role.

## Desired outcome

An authenticated clinic login can select only its approved workspace roles.
The Worker derives and enforces the active role for every clinic API request.
Returning to Admin requires a server-verified four-digit Admin workspace PIN.
Role changes retain the original clinic-user identity and are auditable.

## Scope

- Add Control D1 state for Firebase-login-session workspace roles and Admin PIN verifiers.
- Add Worker APIs to select a workspace role and set/change the Admin PIN.
- Derive effective capabilities from the server-side active role across clinic APIs and Dental OS Store authorization.
- Return both account role and active workspace role in `/v1/me`.
- Record role changes in Control D1 audit events and invalidate workspace role state when a Doctor/Reception account changes or is disabled.
- Keep role switching session-scoped using verified Firebase `auth_time`; never accept an arbitrary role or session identity from the client.
- Deploy the additive backend and Control D1 migration to Cloudflare staging after verification.

## Out of scope

- SaaS web and Dental OS switch controls; they consume this backend contract in follow-up work.
- Changing a clinic user's stored account role as part of a temporary workspace switch.
- Production deployment or changes to production data.

## Acceptance criteria

- [x] Worker returns the active role and its capability set from `/v1/me`.
- [x] Admin may select Admin, Doctor, or Reception; Doctor and Reception may select either Doctor or Reception.
- [x] An Admin role transition from a non-Admin workspace requires a server-verified PIN; invalid attempts are rate-limited.
- [x] Tampered, unauthorized, or stale role state cannot grant capabilities; direct API calls use the active server role.
- [x] Role changes include account identity and from/to roles in an audit event.
- [x] Account role/status changes invalidate stored workspace-role state.
- [x] Worker and web typechecks, web lint, full repo tests, and staging web build pass; Worker auth tests pass after the final runtime edits.
- [x] Control D1 migration applies locally; staging PIN pepper is configured in GitHub and Cloudflare without committing or logging its value.
- [x] Relevant auth/role and staging secret-configuration documentation is updated.

## Impact and dependencies

- Frontend: Future SaaS web and Dental OS controls will call the new endpoints and refresh `/v1/me`.
- Backend/API: Worker clinic actor and Dental OS Store authorization consume active role.
- Data/migrations: New Control D1 workspace-session and PIN tables.
- Authorization/security: Account role remains immutable during a switch; active capabilities are server-derived; Admin PIN is hashed and rate-limited.
- Operations/deployment: Apply the additive migration, then deploy the staging Worker.
- Documentation: Update auth and roles documents with switch policy and API behavior.
- Dependencies or decisions: Existing requested transition matrix is Admin→any, Doctor↔Reception. Doctor/Reception cross-switch intentionally grants the target role's capabilities.

## Implementation plan

1. [x] Add the Control D1 schema, session-role repository, PIN verification, role-switch APIs, and audit events.
2. [x] Make `resolveClinicActor` apply the session's server-held active role for every Worker route.
3. [x] Add focused tests for role transitions, PIN success/failure/lockout, and server-side role resolution.
4. [x] Apply the staging migration, deploy the Worker, and verify staging health and unauthenticated authorization behavior.

## Verification

Local verification passed: repository typechecks, lint, all tests, staging build,
and focused role API checks. Control D1 migration `0014_clinic_workspace_roles.sql`
was applied locally before deployment. The staging branch deploy workflow applied
the staging migration and deployed the Worker successfully. Staging `/health`
returned HTTP 200 with `environment=cloudfare-staging`; unauthenticated `/v1/me`,
role-switch, and PIN routes returned HTTP 401 `clinic_auth_required`. No staging
clinic credentials were available for authenticated live role-switch verification;
authenticated transition/PIN behavior is covered by Worker service/controller tests.

## Delivery record

- Code status: Deployed to Cloudflare staging
- Commit: `485c32dae2bfcaec9a2ee314110d3f6013083dd0` on `cloudfare-staging`
- Workflow: [Deploy Cloudfare staging Platform Worker](https://github.com/Business-It-Partners/dental-saas/actions/runs/40262959186) — success
- Pull request:
- Staging: deployed; health and unauthenticated authorization checks passed
- Production: Not requested / Not deployed

## Status history

- 2026-10-26 — Ready: user explicitly requested implementation, GitHub push, and Cloudflare staging deployment.
- 2026-10-26 — In Progress: isolated worktree created from `origin/cloudfare-staging` at `ae3bf0e`.
- 2026-10-26 — Done: staging migration and Worker deployment succeeded; health and unauthenticated authorization checks passed. Authenticated live switching remains untested because no clinic credentials were provided.

## Remaining work

- Follow-up client integrations: SaaS web and Dental OS consume the deployed role-switch contract.
- The original configurable-PIN behavior was replaced for V1 by the fixed PIN contract in [SYS-0014](../in-progress/SYS-0014-v1-fixed-admin-workspace-pin.md). This ticket records the original backend rollout.
