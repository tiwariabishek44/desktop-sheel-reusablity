# OPS-0011 — Prove full staging recovery cutover and rollback

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Reliability / Security |
| Owner | Operations |
| Priority | Critical |
| Created | 2026-10-12 |
| Updated | 2026-10-12 |

## Problem

Encrypted database/media recovery has passed in isolation, but the application-facing recovery state, replacement binding, authenticated smoke test, and rollback sequence have not yet been exercised together. A backup is not operationally proven until the recovered tenant can be opened safely and the original binding can be restored after a controlled failure or drill.

## Desired outcome

Run a full drill for one explicitly named synthetic staging tenant: create and verify a fresh backup, restore into an isolated D1, enter `recovery_required`, switch only that tenant's binding, perform authenticated read-only application checks, roll back to the original binding, recheck the application, and record measured recovery time with deterministic cleanup.

## Scope

- Add a staging-only full recovery-drill mode for one named tenant.
- Record an active recovery reference so retention protects the artifact during the drill.
- Create an isolated replacement D1 and verify schema/counts and encrypted media recovery checksums.
- Exercise fail-closed `recovery_required` state before cutover and rollback.
- Deploy a staging binding switch for only the selected tenant while preserving all other mappings.
- Run authenticated read-only `/v1/me` and treatment-protocol smoke checks.
- Roll back to the original binding and repeat the smoke check.
- Remove temporary identity/mapping and isolated D1 only after successful rollback.
- Add a manual monthly staging drill workflow and production decision/runbook procedure.

## Out of scope

- Switching any production clinic binding.
- Overwriting a live database or live media.
- Performing patient/clinical/financial writes during the smoke test.
- Automatically deleting an uncertain recovery database or returning an uncertain tenant to active.

## Acceptance criteria

- [x] A fresh staging backup decrypts/imports and its schema/counts/media checks pass.
- [x] `recovery_required` denies clinic API access before cutover and during rollback.
- [x] Only the selected staging tenant binding changes; other tenant mappings remain identical.
- [x] Authenticated read-only application checks pass against the recovered binding.
- [x] Rollback restores the original binding and authenticated checks pass again.
- [x] Failure handling leaves an uncertain tenant in `recovery_required` until rollback is proven.
- [x] Recovery reference, audit evidence, recovery-point age, and measured recovery time are recorded without protected data.
- [x] Temporary identity/mapping and isolated D1 cleanup are verified after successful rollback.
- [x] Monthly staging drill and production approval/communication procedure are documented.

## Impact and dependencies

- Frontend: None.
- Backend/API: Existing clinic authentication fail-closed states; operations script only.
- Data/migrations: Existing backup manifests and recovery-reference metadata.
- Authorization/security: Staging-only, one named tenant, restricted backup/provisioner credentials, temporary Firebase identity removed after the drill.
- Operations/deployment: Temporarily redeploys the staging Worker binding manifest twice; no production deploy or binding change.
- Documentation: Production backup runbook and delivery checklist.
- Dependencies or decisions: OPS-0004, OPS-0005, OPS-0010 complete.

## Implementation plan

1. Add testable recovery state and mapping invariants.
2. Extend the named-tenant staging recovery path with safe switch/smoke/rollback orchestration.
3. Add a confirmation-gated staging workflow and monthly scheduler dispatch.
4. Run the drill against one synthetic staging tenant and verify cleanup.
5. Record evidence and document the production decision boundary.

## Verification

- Full repository typecheck, lint, 438 tests, and local build passed before integration.
- Staging deploy runs `38205932092` and `38206229332` passed.
- Initial drill run `38206009390` stopped before recovery resource creation or binding mutation when a concurrent Cloudflare bookmark request returned an internal error. Commit `9af1ff7` changed the backup to use its export recovery bookmark.
- Successful drill run `38206288050` created verified backup `58a9ad7a-ee3b-4c04-a758-9d73ab61d46f`, restored its Clinic D1, verified one media object, exercised fail-closed state, switched only the selected binding, passed authenticated read-only checks, and rolled back.
- Recovery mechanics measured 33 seconds; the complete workflow including dependency installation and fresh backup took 1 minute 15 seconds. Recovery-point age was under one minute.
- Post-run read-only checks confirmed the tenant/database/schema returned to active/verified on original database `7bfa20c6-8903-4560-aa7a-73c7ca94a9ed`, the manifest is `recovery_tested`, no temporary user remains, the recovery reference is completed, and no `stg-full-recovery-*` database remains.

## Delivery record

- Code status: Complete
- Commits: `af39962`, `9af1ff7`
- Pull requests: staging `#38` and `#39`
- Staging: Full recovery run `38206288050` passed.
- Production: No binding switch requested or permitted.

## Status history

- 2026-10-12 — In Progress: full staging cutover and rollback implementation started after retention dry-run proof passed.
- 2026-10-12 — Done: staging backup, isolated restore, fail-closed state, binding cutover, authenticated smoke, rollback, and cleanup passed.

## Remaining work

- None in this ticket. Any production recovery remains an incident-specific, explicitly authorized operation.
