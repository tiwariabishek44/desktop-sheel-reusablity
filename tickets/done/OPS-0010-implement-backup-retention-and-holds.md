# OPS-0010 — Implement backup retention and holds

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Reliability / Security |
| Owner | Operations |
| Priority | Critical |
| Created | 2026-10-12 |
| Updated | 2026-10-12 |

## Problem

Verified recovery artifacts now accumulate without a deterministic retention decision, hold mechanism, or deletion audit. Enabling deletion without those controls could remove the newest usable recovery point or an artifact needed by an investigation or recovery.

## Desired outcome

Produce deterministic, reviewable retention decisions for tenant and Control D1 backups: keep daily verified recovery points for 30 days, keep monthly verified recovery points for 12 months, protect holds and active recoveries, require a verified replacement, and record dry-run evidence before any production deletion can be separately authorized.

## Scope

- Add retention/hold metadata and an auditable decision record to Control D1.
- Implement deterministic tenant and Control D1 retention selection.
- Protect the newest verified backup, held backups, active recoveries, and backups without a newer verified replacement.
- Give failed/incomplete metadata a short investigation window without treating it as a valid replacement.
- Provide a dry-run workflow and tests using non-production fixtures.
- Document the operator review and later deletion-authorization boundary.

## Out of scope

- Enabling scheduled or automatic production deletion.
- Deleting any current production backup artifact during this ticket.
- Deleting live Clinic D1 records or live R2 media.
- Choosing jurisdiction-specific retention beyond the approved platform minimum.

## Acceptance criteria

- [x] Daily verified backups are retained for 30 days and one verified monthly recovery point is retained for each of the latest 12 calendar months.
- [x] Failed or incomplete attempts remain reviewable for a seven-day investigation window.
- [x] Legal/business holds and active-recovery references make an artifact ineligible for deletion.
- [x] The newest verified backup and any backup without a newer verified replacement are ineligible for deletion.
- [x] Every evaluated backup receives a deterministic reason and dry-run audit record containing operational metadata only.
- [x] Dry-run is the only production-accessible mode; applying deletion requires a future code/configuration change and explicit authorization.
- [x] Non-production fixtures cover daily, monthly, hold, active recovery, newest-backup, replacement, failed, and boundary cases.
- [x] Runbook and backup source-of-truth are updated.

## Impact and dependencies

- Frontend: None.
- Backend/API: Operations scripts only.
- Data/migrations: Add Control D1 retention holds, active recovery references, and audit metadata.
- Authorization/security: Reuse restricted backup credentials; do not expose contents or identifiers beyond operational backup/tenant IDs.
- Operations/deployment: Add manually dispatched dry-run workflow. No deletion schedule.
- Documentation: Production backup runbook and delivery checklist.
- Dependencies or decisions: Work Packages 1–6 and verified manifests must exist.

## Implementation plan

1. Define and test the pure retention selection policy.
2. Add Control D1 metadata tables for holds, recovery use, and audit evidence.
3. Implement a metadata-only dry-run operation and restricted workflow.
4. Apply the additive migration in staging, validate there, then apply it in production without deleting artifacts.
5. Record dry-run evidence and update the runbook and plan.

## Verification

- Full repository typecheck, lint, 434 tests, and local build passed.
- Additive staging migration/deploy runs `38204935537` and `38205085634` passed.
- Initial staging dry-run `38205010620` safely exposed the D1 bound-variable limit; no deletion path ran. Commit `0d4b989` reduced audit batches to 88 variables.
- Staging dry-run `38205158070` evaluated 21 records, recorded deterministic metadata-only audit decisions, identified four expired incomplete candidates, and deleted zero artifacts.
- Production migration `0013_backup_retention_controls.sql` applied successfully without deploying the Worker or changing backup artifacts.
- Production dry-run `38205260165` evaluated 11 records, recorded only keep decisions, and deleted zero artifacts.
- The command rejects `--apply`; both workflows expose only the confirmation-gated dry-run command and receive no R2 credentials.

## Delivery record

- Code status: Complete
- Commits: `1d36773`, `0d4b989`
- Pull requests: staging `#35` and `#36`; production `#37`
- Staging: Migration/deploy and corrected dry-run passed.
- Production: Additive migration and dry-run passed; deletion remains absent and unauthorized.

## Status history

- 2026-10-12 — In Progress: approved retention implementation started after scheduling and backup-only Control D1 proof passed.
- 2026-10-12 — Done: deterministic retention, holds, recovery references, audit decisions, and staging/production dry-run evidence passed with zero artifacts deleted.

## Remaining work

- None in this ticket. A later separately authorized ticket is required before implementing or running deletion.
