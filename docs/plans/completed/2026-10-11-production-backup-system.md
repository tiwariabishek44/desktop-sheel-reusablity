# Production Backup System Delivery Checklist

Status: completed

Created: 2026-10-11

Last updated: 2026-10-12

Scope owner: Dental SaaS platform and operations

Documentation ticket: [OPS-0002 — Establish backup delivery checklist](../../../tickets/done/OPS-0002-establish-backup-delivery-checklist.md)

## Purpose

Deliver a production backup and recovery system that protects every active clinic and the Control D1 database, verifies that recovery artifacts are usable, and gives operators safe evidence of backup health.

This file is the single source of truth for the detailed backup-system delivery order and progress. Individual `OPS-*` tickets own the approved scope, implementation, and acceptance evidence for each work package. Code and workflows own runtime behavior, while maintained operations documents own the final operating procedures.

The broader [50-Clinic System Readiness Plan](../active/2026-10-11-50-clinic-system-readiness.md) records backup as a system-readiness requirement but does not separately track detailed backup progress.

## Status legend

- `[x]` — completed with evidence recorded in the named ticket or this plan.
- `[ ]` — not completed. A checklist item is not authorization to implement or mutate production.
- Each substantial work package requires its own ticket before implementation.

## Safety boundaries

- Never record secret values, private exports, or patient data in tickets, logs, workflow artifacts, or documentation.
- A ticket or checklist item does not authorize a production backup, deployment, D1 export/import, restore, binding switch, credential rotation, deletion, or schedule change.
- Production actions require separate explicit authorization naming production and the exact operation.
- Keep the production workflow limited to the specifically approved clinic until the one-clinic proof and recovery drill have passed.
- Restore only into isolated recovery resources during validation. Do not switch a live clinic binding unless a later ticket and explicit production authorization require it.
- The normal application Worker must not receive access to the dedicated backup destination.
- Prefer non-destructive verification. Delete only explicitly approved temporary recovery resources after evidence has been recorded.

## Current verified position

Verified by `OPS-0001` and `OPS-0003` on 2026-10-11 without running a backup or accessing Namo clinic data:

- [x] Dedicated private production backup bucket exists: `sajilo-dental-backups-production`.
- [x] The backup bucket is separate from the live private-media bucket: `sajilo-dental-private-production`.
- [x] The backup bucket had zero objects and zero bytes after creation.
- [x] Public `r2.dev` access is disabled and no custom domain is attached.
- [x] GitHub `production` environment variables identify the source bucket, destination bucket, and `production-v1` key version.
- [x] The existing backup encryption secret remains configured without being read or replaced.
- [x] GitHub `production` contains names for restricted source-read, destination-read/write, and dedicated D1 backup credentials.
- [x] The workspace owner configured the source R2 credential as Object Read only for the live bucket.
- [x] The workspace owner configured the destination R2 credential as Object Read & Write only for the backup bucket.
- [x] The workspace owner configured the dedicated D1 token with Account D1 Edit for the current Cloudflare account.
- [x] No production backup, D1 operation, deployment, restore, schedule, or live binding change occurred during prerequisite setup.
- [x] Credential behavior was proven with harmless positive and negative access checks in GitHub Actions run `38149248758`; the backup step was skipped and the destination probe was removed.
- [x] A successful Namo production backup and isolated recovery proof completed in run `38152165125` with live source state unchanged.

Evidence: [OPS-0001 — Establish production backup prerequisites](../../../tickets/done/OPS-0001-establish-production-backup-prerequisites.md).

## Required delivery order

Work through these packages in order unless a ticket records why a dependency changed. Do not enable fleet-wide automation until the one-clinic backup and isolated recovery proof have succeeded.

### Work package 1 — repair and separate the backup implementation

Outcome: the implementation uses separate least-privilege source and destination access and is ready for end-to-end staging validation.

- [x] Create the implementation ticket and record approved scope and exclusions (`OPS-0003`, 2026-10-11).
- [x] Inspect the failed production workflow runs and record the exact non-secret failure cause (`OPS-0003`, 2026-10-11).
- [x] Define the environment contract for source bucket, destination bucket, key version, D1 token, and separate R2 credentials.
- [x] Replace the current single-bucket R2 REST behavior with the S3-compatible operations required by the bucket-scoped R2 credentials.
- [x] Use source credentials only to read live private objects.
- [x] Use destination credentials only to write and verify backup objects.
- [x] Use the dedicated D1 backup token for D1 export operations.
- [x] Add harmless positive access checks for each intended permission.
- [x] Add negative checks proving source credentials cannot write and destination credentials cannot access the live source bucket.
- [x] Ensure checks never print credentials, object contents, exports, or patient data.
- [x] Preserve the production named-clinic allowlist and rejection of `--all-active` during this package.
- [x] Preserve production-environment and bucket-name safeguards.
- [x] Fail safely on missing media, failed encryption, checksum mismatch, upload failure, or read-back failure.
- [x] Add automated tests for configuration, access separation, environment guards, manifest generation, and failure handling.
- [x] Run the relevant local typecheck, lint, tests, and local build (`OPS-0003`, 2026-10-11).
- [x] Record implementation and validation evidence in the ticket.

Completion gate:

- The script cannot confuse the live source bucket with the backup destination.
- Least-privilege behavior is demonstrated without reading Namo records or running a Namo backup.
- The code is ready for staging validation; the production credential-only preflight passed, but no production backup was run.

### Work package 2 — prove backup and recovery in staging

Outcome: an end-to-end encrypted clinic backup can be created, verified, and restored into isolated staging recovery resources.

- [x] Create or update the staging validation ticket (`OPS-0004`, 2026-10-11).
- [x] Create a separate private staging backup bucket with public access disabled (`OPS-0004`, 2026-10-11).
- [x] Configure staging source-bucket, destination-bucket, and key-version environment variables (`OPS-0004`, 2026-10-11).
- [x] Configure dedicated staging D1, source-read R2, and destination-read/write R2 secrets (`OPS-0004`, 2026-10-11; names verified without reading values).
- [x] Confirm staging source and destination resources cannot resolve to production resources (`OPS-0004`, run `38151232510`).
- [x] Run a complete staging Clinic D1 export and referenced-media backup (`OPS-0004`, run `38151843277`).
- [x] Encrypt database and media recovery artifacts before destination storage.
- [x] Generate a manifest containing safe identifiers, key version, checksums, counts, schema version, and timestamps.
- [x] Perform encrypted destination read-back and checksum verification.
- [x] Restore the D1 export into a temporary staging recovery database.
- [x] Compare schema version and important non-sensitive record counts.
- [x] Restore or verify referenced media and compare object checksums.
- [x] Exercise missing-object, corrupted-artifact, wrong-key, and partial-upload failures through focused automated failure-path tests.
- [x] Confirm failed or incomplete backups never receive a verified/success status; failed staging runs recorded `failed`.
- [x] Record backup/recovery duration, manifest artifact metadata, and safe workflow evidence in `OPS-0004`.
- [x] Remove only approved temporary staging recovery resources after evidence is recorded; no `stg-recovery-*` database remained.

Completion gate:

- The staging backup and isolated recovery drill pass end to end.
- Failure paths are observable and safe.
- No production resource is read or changed.

### Work package 3 — prove one controlled production clinic backup

Outcome: the currently approved clinic receives one successful encrypted production backup and an isolated recovery proof without changing its live binding.

Prerequisite: work packages 1 and 2 are complete. This package requires separate explicit authorization for the named production backup and recovery operations.

- [x] Create the production proof ticket with the exact clinic, commands/workflow, resources, safeguards, rollback, and evidence plan (`OPS-0005`).
- [x] Confirm the production workflow remains limited to the approved clinic and rejects fleet mode.
- [x] Confirm the destination is `sajilo-dental-backups-production` and not the live media bucket.
- [x] Run one manual production Clinic D1 and referenced-media backup (run `38152165125`).
- [x] Verify encryption, manifest, checksums, object counts, and encrypted destination read-back.
- [x] Confirm the backup does not modify the clinic's live D1 or live R2 objects; source bucket remained 145 objects/18.8 MB.
- [x] Restore the D1 export only into a temporary isolated recovery database.
- [x] Verify schema version and important non-sensitive record counts.
- [x] Verify required media artifacts from the recovery set without exposing their contents.
- [x] Record recovery-point time and measured backup/recovery duration (`OPS-0005`, 47-second workflow).
- [x] Confirm no live Worker binding was switched.
- [x] Remove only explicitly approved temporary recovery resources after evidence is recorded; no `prod-recovery-*` database remained.
- [x] Record safe workflow links, artifact identifiers, and results in the ticket.

Completion gate:

- One production clinic has a verified, recoverable backup in the dedicated bucket.
- The isolated recovery proof passes.
- The live clinic remains unchanged and available.

### Work package 4 — back up Control D1

Outcome: critical control-plane records can be reconstructed independently from an encrypted, verified backup.

- [x] Create the Control D1 backup ticket (`OPS-0006`).
- [x] Define the required control-plane tables and verification counts; all application tables are compared.
- [x] Export Control D1 with the dedicated D1 backup credential.
- [x] Encrypt the export before destination storage.
- [x] Write a versioned manifest and checksums.
- [x] Perform encrypted read-back verification.
- [x] Restore into a temporary isolated Control D1 recovery database.
- [x] Verify tenant mappings, platform administrators, operation state, audit evidence, schema state, and backup metadata through all-table count comparison.
- [x] Record safe evidence and measured backup/recovery duration (`OPS-0006`; staging 64 seconds, production 58 seconds).
- [x] Remove only explicitly approved temporary recovery resources after evidence is recorded; both post-run checks were empty.

Completion gate:

- A verified Control D1 recovery artifact exists.
- Isolated reconstruction proves the required control-plane records are recoverable.

### Work package 5 — support every active clinic safely

Outcome: a coordinator backs up all eligible active clinics with bounded concurrency and isolated results.

- [x] Create the fleet-backup ticket (`OPS-0007`).
- [x] Define backup eligibility from the authoritative active-tenant state.
- [x] Create one independently traceable backup job per tenant.
- [x] Limit concurrency initially to a measured safe value of three clinics.
- [x] Add per-tenant idempotency and locking.
- [x] Ensure one tenant failure does not stop or hide other tenant results.
- [x] Make failed tenant jobs independently retryable.
- [x] Produce a final fleet summary containing operational metadata only.
- [x] Add reconciliation for missing, stuck, duplicate, and partially completed jobs.
- [x] Preserve a restricted named-tenant/manual mode for controlled diagnosis.
- [x] Test failure states locally and multiple tenants in staging.
- [x] Measure staging behavior before approving production fleet mode (10 tenants, 10 verified results, bounded at 3, 6 minutes 11 seconds).

Completion gate:

- Every eligible tenant receives an independent result.
- Fleet behavior is bounded, retryable, observable, and demonstrated in staging.
- Production fleet mode remains disabled until explicitly authorized.

### Work package 6 — schedule, freshness checks, and alerts

Outcome: backups run automatically and missing or failed protection becomes an actionable operator signal.

- [x] Create the scheduling and alerting ticket (`OPS-0009`).
- [x] Schedule daily Clinic D1 and tenant-media recovery backups.
- [x] Schedule daily Control D1 backup.
- [x] Run a daily freshness check after the expected backup window.
- [x] Provide a restricted manual backup before schema migrations or risky operations.
- [x] Alert on tenant backup failure.
- [x] Alert on Control D1 backup failure.
- [x] Alert on stale or missing verified backup coverage.
- [x] Alert when a backup remains running beyond its expected duration.
- [x] Alert on encryption, checksum, read-back, manifest, or media verification failure.
- [x] Alert on a failed recovery drill.
- [x] Define alert severity, destination, owner, acknowledgement, and escalation.
- [x] Send and acknowledge a safe test alert.

Completion gate:

- Scheduled backups and freshness checks produce per-tenant and Control D1 evidence.
- Every defined failure reaches an accountable operator without protected data.

### Work package 7 — implement retention and holds

Outcome: recovery artifacts are retained for the approved periods and deleted only through safe, auditable policy.

- [x] Create the retention ticket (`OPS-0010`, 2026-10-12).
- [x] Retain daily verified backups for 30 days.
- [x] Retain verified monthly backups for 12 months.
- [x] Define a short investigation window for failed or incomplete artifacts.
- [x] Support legal and business holds that exclude protected artifacts from cleanup.
- [x] Add deletion eligibility checks and an audit record.
- [x] Provide dry-run output before enabling deletion.
- [x] Prevent deletion of the newest valid backup.
- [x] Prevent deletion of a backup used by an active recovery.
- [x] Prevent deletion of a held backup.
- [x] Prevent deletion when a verified replacement does not exist.
- [x] Test retention using non-production fixtures before any production deletion is authorized.

Completion gate:

- Retention decisions are deterministic, reviewable, and tested.
- No production deletion is enabled merely by completing the implementation.

### Work package 8 — complete recovery and cutover drill

Outcome: the full recovery path, including application compatibility and rollback, is proven without endangering another tenant.

- [x] Create the full recovery-drill ticket (`OPS-0011`, 2026-10-12).
- [x] Prove the required encryption key version is available through the approved recovery process.
- [x] Decrypt and import Clinic D1 into an isolated replacement database.
- [x] Verify schema version, checksums, and important non-sensitive record counts.
- [x] Restore and verify required R2 recovery objects and checksums.
- [x] Confirm the recovered tenant remains isolated from every other tenant.
- [x] Run approved authenticated application/API smoke tests against the recovery resources.
- [x] Test the binding-switch procedure in staging first.
- [x] Test rollback when the switch or post-switch checks fail.
- [x] Define and exercise the `recovery_required` state for uncertain outcomes.
- [x] Record measured recovery time and recovery-point age.
- [x] Document the production recovery decision, communication, approval, and evidence procedure.
- [x] Schedule a monthly isolated recovery drill after the procedure is approved.

Completion gate:

- Database, media, application behavior, tenant isolation, switch, and rollback are proven.
- Recovery time objective and recovery point objective can be set from measured evidence.

### Work package 9 — expose safe backup health in Super Admin

Outcome: a restricted operator can identify backup gaps without seeing patient records or backup contents.

- [x] Create the cross-repository implementation tickets (`OPS-0012` and Super Admin `ADM-0001`, 2026-10-12).
- [x] Expose only authorized operational backup metadata from the platform boundary.
- [x] Show each clinic's last attempted and last successful backup times.
- [x] Show current status, backup age, and required operator action.
- [x] Show database verification state and media object count.
- [x] Show latest recovery-drill date and result.
- [x] Show Control D1 backup freshness separately.
- [x] Keep patient, clinical, financial, export, and backup-content data outside Super Admin.
- [x] Add authorization, tenant-isolation, contract, and UI tests.

Completion gate:

- An authorized operator can identify missing, stale, failed, and healthy coverage.
- The interface exposes operational metadata only.

## Recovery-point consistency rules to decide and enforce

The Clinic D1 export and referenced R2 objects must represent a compatible recovery point. Before fleet automation, the owning tickets must make these rules explicit and test them:

- [x] Media object paths are immutable after association with a durable clinical record, or an equivalent versioning rule is implemented.
- [x] A logical withdrawal or replacement does not immediately destroy an object required by retained recovery points.
- [x] The backup records the media inventory that corresponds to its database recovery point.
- [x] Destructive media cleanup cannot remove objects required by retained backups or active recovery.
- [x] A backup is never marked verified when a required referenced object is missing or has the wrong checksum.
- [x] The manifest records enough version and timing information to detect an incompatible database/media set.

## Evidence register

| Work package | Owning ticket | Status | Evidence |
| --- | --- | --- | --- |
| Prerequisites | `OPS-0001` | Done | Dedicated private bucket, GitHub environment names, restricted credential configuration, and non-access safeguards recorded in the completed ticket. |
| Delivery checklist | `OPS-0002` | Done | This plan created and linked as the detailed backup source of truth. |
| 1. Repair and separate implementation | `OPS-0003` | Done | Separated D1 and bucket-scoped R2 credentials, policy checks, and production credential preflight passed. |
| 2. Staging proof | `OPS-0004` | Done | Encrypted tenant backup and isolated staging recovery passed in run `38151843277`. |
| 3. One-clinic production proof | `OPS-0005` | Done | Namo encrypted backup and isolated recovery passed in run `38152165125` without changing the live source. |
| 4. Control D1 | `OPS-0006` | Done | Encrypted staging and production Control D1 backups and isolated reconstruction passed. |
| 5. Fleet orchestration | `OPS-0007` | Done | Staging run `38153711949` verified all 10 eligible tenants with maximum concurrency 3 and complete reconciliation. |
| 6. Schedule and alerts | `OPS-0009` | Done | Scheduled secretless dispatch, production health, assigned test-alert lifecycle, and backup-only Control D1 proof passed. |
| 7. Retention | `OPS-0010` | Done | Staging and production dry-runs recorded deterministic audit decisions; no deletion path exists and zero artifacts were deleted. |
| 8. Full recovery | `OPS-0011` | Done | Staging run `38206288050` proved restore, isolation, fail-closed state, authenticated smoke, binding switch, rollback, and cleanup in 33 seconds of recovery mechanics. |
| 9. Super Admin health | `OPS-0012` + `ADM-0001` | Done | Staging and production API/Hosting deployments passed; production authenticated view showed six healthy active clinics, zero requiring attention, and healthy Control D1 with no recovery-content controls. |

Update this table when a ticket is created, changes status, or records decisive evidence. Do not copy detailed ticket evidence into this plan.

## Final completion definition

The production backup system is complete only when all of the following are true:

- [x] Every eligible active clinic receives scheduled, encrypted, verified database and media recovery artifacts.
- [x] Control D1 receives scheduled, encrypted, verified recovery artifacts.
- [x] Freshness checks and tested alerts identify gaps promptly.
- [x] Retention and holds operate safely with dry-run and audit evidence.
- [x] A full isolated clinic recovery, application smoke test, binding switch, and rollback have been demonstrated safely.
- [x] Recovery time and recovery point objectives are defined from measured evidence.
- [x] Super Admin exposes authorized operational health without protected contents.
- [x] Maintained runbooks cover backup, failure diagnosis, recovery, cutover, rollback, retention, and escalation.
- [x] Every implementation ticket is complete with non-secret verification evidence.

## Decisions and discoveries

- 2026-10-11 — Use the Dental SaaS repository as the owner of platform backup documentation and tickets; the parent `fewa_demo` folder is only a local routing workspace.
- 2026-10-11 — Use a dedicated private production backup bucket instead of writing recovery artifacts into the live private-media bucket.
- 2026-10-11 — Use separate bucket-scoped R2 credentials for live-source read and backup-destination read/write access.
- 2026-10-11 — Bucket-scoped R2 credentials use the S3-compatible API, so the current single-bucket REST implementation requires refactoring.
- 2026-10-11 — Prove one clinic backup and isolated recovery before enabling all-active fleet execution.
- 2026-10-11 — Maintain detailed backup progress only in this file; the 50-clinic plan retains readiness summaries and links here.
- 2026-10-11 — The first reviewed production run failed before network access because the encryption secret was absent; the second reached D1 export and failed on the old R2 REST upload with HTTP 403.
- 2026-10-11 — Credential preflight uses metadata access plus uniquely named zero-content/source-denial and destination-read/write probes; it must not be executed against production without explicit production authorization.

## Progress log

- 2026-10-11 — Production backup resource and credential prerequisites completed under `OPS-0001`; no backup or Namo data access occurred.
- 2026-10-11 — Dedicated backup delivery checklist established under `OPS-0002`.
- 2026-10-11 — Work Package 1 moved to verification under `OPS-0003`; separate S3 clients, dedicated D1 authentication, workflow contracts, preflight checks, and full local verification pass. No external workflow was run.
- 2026-10-11 — Work Package 1 implementation recorded in commit `e9051b2`.
- 2026-10-11 — Work Package 2 started under `OPS-0004`; created the empty private `sajilo-dental-backups-staging` bucket and configured non-secret GitHub staging variables. No backup ran.
- 2026-10-11 — Work Packages 1 through 4 completed under `OPS-0003` through `OPS-0006`, including staging, Namo production, and Control D1 isolated recovery evidence.
- 2026-10-11 — Work Package 5 completed under `OPS-0007`; staging fleet run `38153711949` produced 10 independently tracked verified results with maximum concurrency three.
- 2026-10-11 — Initial production fleet run `38154474540` selected six eligible tenants and verified Namo, but safely rejected the five non-Namo mappings at a retained single-tenant assertion; `OPS-0008` owns the fix and production retry.
- 2026-10-11 — `OPS-0008` corrected the retained assertion; production retry `38154886525` verified all six eligible tenants and 131 referenced media objects with complete reconciliation.
- 2026-10-12 — Work Package 6 completed under `OPS-0009`; scheduled dispatch, production health, test-alert acknowledgement, and backup-only Control D1 run `38204428550` passed.
- 2026-10-12 — Work Package 7 started under `OPS-0010`; implementation is constrained to deterministic retention decisions and dry-run evidence, with production deletion excluded.
- 2026-10-12 — Work Package 7 completed under `OPS-0010`; staging run `38205158070` and production run `38205260165` recorded dry-run audit decisions and deleted zero artifacts.
- 2026-10-12 — Work Package 8 started under `OPS-0011`; only an explicitly named synthetic staging tenant may undergo binding switch and rollback testing.
- 2026-10-12 — Work Package 8 completed under `OPS-0011`; staging run `38206288050` passed the full recovery/cutover/rollback drill and restored the original active binding.
- 2026-10-12 — Work Package 9 completed under `OPS-0012` and `ADM-0001`; staging and production deployments plus authenticated API/UI checks passed. The live production view reported all six active clinics and Control D1 healthy.
- 2026-10-12 — All final completion gates passed; this plan moved from `active/` to `completed/`.

## Final outcome

Not complete. Prerequisites and Work Packages 1 through 5 are complete. Scheduling and alerting, retention and holds, full recovery/cutover evidence, and operator visibility remain.
