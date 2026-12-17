# Production Backup Operations Runbook

This runbook owns routine production backup timing, health signals, and first-response actions. The detailed design and retention rules remain in `docs/system/detailed-architecture/05-backup-recovery-and-retention.md`; completed implementation evidence remains in `docs/plans/completed/2026-10-11-production-backup-system.md`.

## Daily sequence

GitHub Actions cron uses UTC. Nepal-time equivalents do not change seasonally.

| UTC | Nepal time | Operation |
| --- | --- | --- |
| 18:15 | 00:00 | Dispatch the bounded active-tenant fleet backup on the `production` ref. |
| 18:45 | 00:30 | Dispatch the encrypted Control D1 backup on the `production` ref. |
| 20:15 | 02:00 | Dispatch the production backup-health check after the backup window. |

The scheduler workflow lives on the repository default branch because GitHub cron starts only there. It has no Cloudflare or backup secrets. It may only dispatch the named workflows on the `production` ref. Those jobs must enter the branch-restricted `production` environment before GitHub releases production credentials.

Tenant jobs run independently with `max-parallel: 3` and `fail-fast: false`. Control D1 daily backup performs encrypted destination read-back but does not create a temporary recovery database. Recovery drills remain explicit operations.

## Manual pre-change backup

Before a risky schema migration or production operation:

1. Dispatch `production-tenant-backup-fleet.yml` on the `production` ref. Supply an affected tenant UUID for a scoped backup or leave it empty only when the whole active fleet is intended.
2. Enter confirmation `BACKUP-ACTIVE-TENANTS-PRODUCTION`.
3. For Control D1, dispatch `production-control-backup.yml` with preflight disabled, recovery drill disabled, and confirmation `BACKUP-CONTROL-PRODUCTION`.
4. Do not begin the risky operation until the applicable backup manifests are `verified` and fleet reconciliation is green.

An isolated Control D1 recovery drill requires `recovery_drill=true` and confirmation `BACKUP-AND-RECOVERY-TEST-CONTROL-PRODUCTION`.

## Health rules

The health check is critical when any of these conditions exists:

- An active tenant or Control D1 has no verified backup.
- Its newest verified backup is older than 36 hours.
- Its latest backup attempt failed.
- Its latest attempt remains `running` for more than 90 minutes.

Encryption, checksum, read-back, manifest, media, export, and recovery-drill errors fail their originating workflow. The later health check also detects the resulting failed or stale coverage.

## Alert ownership and acknowledgement

- Severity: Critical.
- Primary destination: a deduplicated GitHub issue labelled `backup-alert`.
- Owner: the production environment variable `BACKUP_ALERT_ASSIGNEE`; currently the repository operator.
- Safe contents: tenant UUID/status/timestamps and workflow links only. Never paste patient data, clinic records, object contents, exports, or credentials.
- Acknowledgement: the assignee comments that investigation has started. Close only after a successful retry or an accepted documented exception; a healthy automated check also closes the issue with recovery evidence.
- Escalation: every subsequent unhealthy daily check reopens or comments on the same issue and GitHub Actions remains failed. An unacknowledged issue after one business day requires the repository owner to stop risky production changes and resolve the backup gap before onboarding or migration work continues.

## First response

1. Open the failed workflow from the alert link.
2. Identify whether the failure is tenant-specific, Control D1, credential/configuration, or fleet reconciliation.
3. Do not rotate credentials or delete artifacts during diagnosis.
4. Retry only the failed tenant when possible; otherwise rerun the bounded fleet.
5. Confirm the resulting manifest is `verified` or `recovery_tested` and run the health check again.
6. Record non-secret evidence in the owning ticket and acknowledge/close the alert.

## Safe alert test

Dispatch `production-backup-health.yml` on `production` with mode `test-alert` and confirmation `TEST-BACKUP-ALERT-PRODUCTION`. The workflow creates an assigned issue containing no backup data, comments an acknowledgement, and closes it. It does not query D1 or perform a backup.

## Retention review

The initial minimum policy keeps daily verified recovery points for 30 days and the latest verified recovery point in each of the latest 12 UTC calendar months. Failed or incomplete attempts remain reviewable for seven days. An active legal/business hold or active recovery reference always prevents eligibility.

Dispatch `production-backup-retention-dry-run.yml` on `production` with confirmation `EVALUATE-BACKUP-RETENTION-PRODUCTION` to record and summarize decisions. The workflow supports dry-run only: it cannot delete R2 objects, live media, D1 records, or manifest rows. Review the metadata-only reason counts and `backup_retention_audit_decisions` evidence.

A backup is never a deletion candidate when it is the newest verified recovery point, is held, is used by an active recovery, is inside a required window, or lacks a newer verified replacement. Actual artifact deletion is disabled and requires a separate implementation review plus explicit production authorization. Retention expiry never authorizes deletion of live Clinic D1 or live R2 media.

## Full recovery drill and production cutover

The staging full-recovery workflow runs monthly at 03:15 UTC on the first day of the month and can be dispatched manually for one explicitly named synthetic staging tenant. It creates a fresh encrypted recovery point, decrypts and imports it into an isolated D1, verifies every table count and referenced media checksum, enters `recovery_required`, changes only the selected binding, performs authenticated read-only application checks, and then rolls back to the original binding and checks it again.

`recovery_required` is the fail-closed state. The tenant, database, and schema are placed there before a binding change or rollback. Clinic API access remains denied until the binding deployment and read-only verification succeed. If rollback is uncertain, leave the tenant in `recovery_required`, retain the recovery database and active recovery reference, stop unrelated deployment work, and escalate through the critical backup alert path.

A production recovery requires a separate incident record and explicit authorization naming the tenant, backup ID, approver, planned recovery database, communication owner, cutover window, verification owner, and rollback trigger. Before any production switch:

1. Confirm the encrypted manifest, key version, checksums, schema, recovery-point age, and isolated restore evidence.
2. Notify the clinic owner of the maintenance window and expected recovery point.
3. Capture a fresh pre-change backup where safely possible.
4. Place only the affected tenant in `recovery_required` and confirm access is denied.
5. Deploy only that tenant's replacement binding and verify all other mappings are unchanged.
6. Run approved authenticated read-only checks before returning the tenant to `active`.
7. Roll back immediately when binding deployment, isolation, schema, checksum, or application checks are uncertain.
8. Record timing, decision, approver, result, and safe audit evidence; never include patient data or backup contents.

Do not remove the prior database or isolated recovery resources until the approved observation window ends. The staging drill never authorizes a production binding switch.
