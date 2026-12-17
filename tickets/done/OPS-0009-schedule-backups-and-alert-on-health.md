# OPS-0009 — Schedule backups and alert on health gaps

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Reliability / Security |
| Owner | Operations |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-12 |

## Problem

Tenant and Control D1 backups now work when manually dispatched, but protection still depends on a person remembering to run them. Missing, stale, failed, or stuck backups do not yet create an accountable operator signal.

## Desired outcome

Dispatch production tenant and Control D1 backups daily from the repository default branch without exposing production secrets to staging code, check freshness after the backup window, and create one deduplicated GitHub issue alert assigned to the accountable operator when health is degraded.

## Scope

- Add a daily default-branch scheduler that dispatches production-ref workflows.
- Keep production secrets restricted to jobs whose workflow ref is `production`.
- Add a backup-only Control D1 mode so the daily job does not create a temporary recovery database.
- Check per-tenant and Control D1 latest attempt, latest verified success, stale age, and stuck-running age.
- Open/reopen and update one metadata-only critical GitHub issue on failure; close it after recovery.
- Provide and execute a safe test-alert path.
- Maintain a restricted manual path before risky migrations or operations.

## Out of scope

- Artifact deletion or retention enforcement.
- Full application recovery, live binding cutover, or rollback.
- Patient data, clinic names, artifact contents, or secret values in alerts.

## Acceptance criteria

- [x] Daily tenant fleet and Control D1 jobs are scheduled in non-overlapping windows.
- [x] Production environment secrets remain unavailable to the default staging branch.
- [x] A post-window health check detects missing/stale success, latest failure, and overlong running state.
- [x] Backup/encryption/read-back/media/recovery failures surface through workflow failure and the health alert path.
- [x] Alerts use operational metadata only, have a documented critical severity, destination, owner, acknowledgement, and escalation rule.
- [x] A safe test alert is created, assigned, acknowledged, and closed.
- [x] Healthy live evidence passes after the production fleet and Control D1 proofs.
- [x] Operator runbook and backup source-of-truth are updated.

## Impact and dependencies

- Frontend: None.
- Backend/API: Operations scripts only.
- Data/migrations: None.
- Authorization/security: Production secrets remain scoped to the production environment and production workflow ref.
- Operations/deployment: Adds GitHub scheduling, health, and issue-alert workflows.
- Documentation: Backup plan and operator runbook.
- Dependencies or decisions: Production fleet run `38154886525` and Control D1 run `38153211030` passed.

## Implementation plan

1. Add testable health evaluation and a production health workflow.
2. Add a backup-only Control D1 mode.
3. Add the default-branch dispatcher for production-ref workflows.
4. Prove health and alert behavior without exposing protected data.
5. Integrate through staging and production, then activate the schedule.

## Verification

- Focused backup tests passed: 35 tests across tenant, fleet, Control D1, and health policy suites.
- Scheduler workflow run `38155935137` dispatched production health from the secretless default branch; downstream run `38155942521` passed on the `production` ref.
- Direct production health run `38155862058` passed against the verified tenant fleet and Control D1 manifests.
- Safe test-alert run `38155893031` created assigned issue `#34`, recorded acknowledgement, and closed it without reading backup data.
- Resumed scheduler run `38204421054` dispatched backup-only Control D1 run `38204428550`; the encrypted backup completed as `verified`, the recovery step was skipped, and the live Control D1 verification query wrote zero rows.
- The scheduler was re-enabled after the power-outage pause and its GitHub Actions state was verified as `active`.

## Delivery record

- Code status: Complete
- Commit: `bda3db3`
- Staging integration: PR `#32`, merge commit `4cd0ef7`; staging deploy run `38155758250` passed.
- Production integration: PR `#33`, merge commit `c1ce40f`.
- Production proof: health `38155862058`; alert `38155893031`; scheduled Control backup dispatch `38204421054` and backup `38204428550`.

## Status history

- 2026-10-11 — In Progress: scheduling and health implementation started after the successful six-tenant production fleet proof.
- 2026-10-12 — Done: the schedule, health evaluation, assigned alert lifecycle, secretless dispatch, and backup-only Control D1 path passed live production-safe verification.

## Remaining work

- None in this ticket. Retention enforcement and full recovery drills are tracked separately.
