# Namo Dental Historical Patient Migration

## Document authority

This document is the single source of truth for preparing, rehearsing, approving, and executing the Namo Dental historical patient migration. Update this file whenever a decision, status, blocker, artifact, validation result, approval, or production outcome changes.

Do not rely on chat history as implementation authority when it conflicts with this document. Do not mark a checklist item complete without recording its evidence in the relevant section.

Last updated: 2026-10-07

Status: production patient migration completed on 2026-10-07. Namo production contains exactly 1,839 approved historical patients and 1,839 blank medical profiles, 48 historical serial positions remain unused, the prefix is `NAMO`, and the live counter is 1,887. Exact CSV-to-database field reconciliation, duplicate checks, foreign-key checks, reserved-position checks, and unintended-table checks passed. The public frontend and Worker health endpoints return HTTP 200. Authenticated UI acceptance remains for the clinic owner because the available browser session is logged out. Fifty excluded source records remain pending doctor correction.

## Objective

Import the clinic's historical patient register into Namo Dental while preserving the original patient serial positions, keeping incomplete positions available for later correction, avoiding invented clinical data, and proving the process in an isolated staging tenant before any production write.

Observable outcome: approved historical patients exist exactly once under their intended `NAMO-xxxx` numbers, unresolved positions remain unused and recoverable, the live counter starts after the historical range, and database/UI verification reconciles to the approved migration package.

## Scope

- Audit source serial numbers and produce the authoritative source-to-patient-number map.
- Prepare a patient-only migration package and source trace.
- Harden and test the migration importer.
- Provision and use an isolated staging tenant for rehearsal.
- Verify database and application behaviour in staging.
- Perform production read-only preflight, backup, explicitly approved patient migration, and post-migration verification.
- Process corrected reserved positions later as a separate approved batch.

## Explicit exclusions

- No full staging database dump or database replacement in production.
- No migration of staging tenant configuration, branch IDs, users, counters, audit history, receipts, or test records.
- No inferred date of birth or fabricated clinical information.
- No allergies, complaints, treatment plans, appointments, payments, or notes derived from this patient register.
- No automatic resolution of duplicated, missing, malformed, or ambiguous source codes.
- No commit, push, workflow change, staging write, backup operation, or production write without its separate approval.

## Affected boundaries

- Data: local patient CSVs, serial audit, patient-only package, exception package, hashes, and migration evidence.
- Backend: `apps/platform-worker/operations/` migration tooling and its tests.
- Database: a temporary staging Clinic D1 followed, after approval, by the Namo production Clinic D1 patient, medical-profile, and counter records only.
- Frontend: no planned implementation change; staging and production clinic UI are used for behavioural verification.
- Control plane: tenant/database/actor discovery and temporary staging-tenant provisioning through the normal platform flow.
- Operations: dry runs, backups, bounded imports, stop conditions, reconciliation, rollback evidence, and optional protected GitHub workflow.
- Documentation: this plan and its evidence log.

## Milestones

- [x] M1: Serial audit reconciles all 1,889 records and identifies every ready, reserved, conflicting, and unassigned position.
- [x] M2: Final hashed patient package and hardened importer pass focused and full validation.
- [x] M3: Isolated staging tenant is provisioned and passes a real-binding no-write dry run.
- [x] M4: Staging rehearsal import and database/application-API verification pass from a controlled starting state.
- [x] M5: Code is reviewed and delivered under separate commit/push approval.
- [x] M6: Production preflight, backup, final dry run, and owner write approval are recorded.
- [x] M7: Production import and post-import reconciliation pass.
- [ ] M8: Later corrected records fill their reserved positions under separate approval.

## Non-negotiable decisions

- Preserve the source `Code No.` as the historical patient-number suffix where it is valid and unambiguous.
- The intended mapping is `Code No. 1` to `NAMO-0001`, `Code No. 25` to `NAMO-0025`, and so on.
- Do not compact or renumber around incomplete records. Their `NAMO-xxxx` positions remain reserved.
- Do not create active fake patients merely to occupy reserved positions.
- Unknown optional values become database `NULL`, not empty-string facts, zeroes, guesses, or the literal text `NULL`.
- Do not infer date of birth from reported age. `date_of_birth` remains `NULL` when it was not supplied.
- Shared household phone numbers are allowed and do not identify a patient uniquely.
- Do not invent allergies, medical history, complaints, treatment plans, language, or emergency contacts.
- Patient numbers remain stable between rehearsal and production. Environment-specific IDs, branch IDs, actor IDs, timestamps, and audit data must be bound separately in each environment.
- Rehearse with a dedicated staging tenant and database. Do not copy a full staging database into production.
- Promote only an approved patient-only package and migration procedure to production.
- No staging or production mutation occurs without the explicit approval gate for that phase.

## Current verified state

### Source preparation

- [x] Eight supplied CSV chunks were inventoried.
- [x] 1,896 physical rows were processed.
- [x] Seven repeated chunk-boundary rows were removed.
- [x] 1,889 unique historical records remain.
- [x] 1,858 records passed the current required-field gate.
- [x] 31 records were separated for correction or conflict resolution.
- [x] Source chunks were preserved unchanged and hashed during transformation.
- [x] Bikram Sambat registration dates were converted to Gregorian ISO dates where structurally valid.
- [x] Recognisable Age/Sex and Code/Date column reversals were corrected without guessing ambiguous data.

### Prepared artifacts

Local artifact directory, outside this repository:

`/home/master-x/Desktop/fewa_demo/patient-record-migration-output`

Authoritative working artifacts:

- `namo-dental-serial-audit.xlsx`: authoritative Phase 1 review workbook with summary, all 1,887 serial positions, all 1,889 source records, 19 doctor-review decisions, and field definitions.
- `namo-dental-serial-audit-records.csv`: record-level serial classification and source trace.
- `namo-dental-serial-position-map.csv`: complete `NAMO-0001` through `NAMO-1887` position map.
- `namo-dental-serial-doctor-review.csv`: the 19 decisions requiring doctor confirmation.
- `namo-dental-serial-audit-summary.json`: policies, counts, source/output hashes, and reconciliation checks.
- `namo-dental-patients-prepared-1858.csv`: current 1,858-row schema-shaped dataset. This must be regenerated after the serial-number audit because its system-managed patient-number fields are intentionally blank.
- `namo-dental-patient-migration-final-review.xlsx`: review workbook containing summary, patient data, source trace, and field rules.
- `patient-record-exceptions.csv`: the 31 currently blocked records.
- `patient-record-transform-summary.json`: transformation policies, counts, and source hashes.
- `namo-dental-patient-import-dry-run.json`: local simulated dry-run evidence using synthetic bindings only.
- `namo-dental-staging-patients-ready-1839.csv`: authoritative staging insert package; SHA-256 `aa8afde7e8509de5ab1657f4aa1e016d125dfe7a11f393556a3679a9ce06309c`.
- `namo-dental-staging-patients-ready-1839-final.csv`: frozen final staging-ready package; 1,839 rows and SHA-256 `744c4b2b2cfabfd63a90b4fbac65d8a91ed952a2d61e68224cc02fe0292f1106`.
- `namo-dental-date-finalization.xlsx`, `namo-dental-date-corrections-final.csv`, and `namo-dental-date-chronology-retained.csv`: final date evidence. Thirty-nine structurally supported corrections are applied; eight reviewed small chronology reversals retain their original source dates.
- `namo-dental-staging-final-verification.json`: final reconciliation of the frozen 1,839-row package to the staging database.
- `namo-dental-staging-source-trace.csv`: source trace for all 1,839 inserted historical patients.
- `namo-dental-staging-excluded-50.csv`: all source records excluded pending doctor correction.
- `namo-dental-staging-migration-package.xlsx`: reviewed package workbook with summary, ready patients, excluded records, trace, and field rules.
- `namo-dental-staging-dry-run.json`: no-write report using the real isolated staging bindings.
- `namo-dental-staging-import-report.json`: 19-batch staging import report.
- `namo-dental-staging-postimport-dry-run.json`: restart/idempotency evidence showing 0 pending and 1,839 already applied.
- `namo-dental-staging-verification.json`: exact package/database reconciliation and integrity checks.
- `namo-dental-staging-api-readback.json`: representative early/middle/late/shared-phone/sparse application-API readback evidence.
- `namo-dental-staging-counter-verification.json`: normal registration proof for synthetic `NAMO-1888`.
- `namo-staging-preimport.sql` and `namo-staging-postverification.sql`: permission-`600` staging snapshots.

### Importer implementation

- [x] A local dry-run-only importer was created.
- [x] The importer rejects pre-bound system fields and invalid required values.
- [x] The importer converts blank optional values to SQL-null candidates.
- [x] Shared phone numbers are accepted and reported as warnings.
- [x] Ten focused importer tests passed.
- [x] The full Platform Worker test suite passed: 318 tests across 33 files.
- [x] Platform Worker TypeScript checking passed.
- [x] The complete 1,858-row synthetic dry run passed with zero validation errors and zero database writes.
- [x] Changed patient-number assignment from compact sequencing to verified historical `Code No.` mapping.
- [x] Added reserved-position and legacy-code-conflict reporting in the authoritative package.
- [x] Added read-only collision checks and exact restart reconciliation against the selected target.
- [x] Added controlled, restart-safe import batches and stop-on-failure behaviour.
- [x] Restricted the write-capable importer to the allowlisted staging Control D1, a `stg-` Clinic D1, an immutable input hash, and explicit confirmation text.

Current local, uncommitted implementation files:

- `apps/platform-worker/operations/patient-migration-importer.mjs`
- `apps/platform-worker/operations/patient-migration-importer-lib.mjs`
- `apps/platform-worker/test/operations/patientMigrationImporter.test.mjs`
- `apps/platform-worker/package.json`
- `apps/platform-worker/operations/provision-namo-migration-staging.mjs`
- `apps/platform-worker/operations/verify-namo-staging-import.mjs`
- `apps/platform-worker/operations/verify-namo-staging-api-readback.mjs`
- `apps/platform-worker/operations/verify-namo-staging-counter-api.mjs`

### Production target discovery

The following facts were re-verified with read-only Cloudflare D1 queries on 2026-10-07. Those queries reported zero rows written.

- Clinic: Namo Dental Care
- Tenant ID: `cad91dd3-98b5-462e-8c01-5b416fce767e`
- Clinic D1 name: `sajilo-dental-clinic-prod-namo-cad91dd398b5`
- Clinic D1 ID: `003a4fac-aa20-4d5f-8558-daa8811bbe94`
- Worker binding: `CLINIC_CAD91DD398B5462E`
- Tenant status: active
- Database state: active
- Expected and observed schema version: `2026.10.04.16`
- Schema status: verified
- One enabled, linked clinic administrator exists: `34038879-9409-4484-9a33-cb0390e41863`. This actor still requires explicit approval as the migration actor before a write.
- [x] Read the production default branch: active `MAIN` / `6f8b76a5-44fa-452f-aa30-f902b746deb5`.
- [x] Read the production patient-number prefix: `PT`. This must become `NAMO` only after a verified backup and explicit write approval.
- [x] Read the production patient-number counter: `0`.
- [x] Count and profile existing production patients without modifying them: `0` patients and `0` medical profiles.
- [x] Check for existing `NAMO-xxxx` collisions: none because the patient table is empty.

### Production promotion blockers found on 2026-10-07

- The reviewed migration package is ready, but the importer implementation is still local/uncommitted and is not present on `origin/production`.
- The importer deliberately rejects every environment except `cloudfare-staging`, accepts only the staging Control D1, requires an `stg-` Clinic D1 name, and uses a staging-only confirmation phrase.
- The shared migration library also rejects a target whose environment is not `cloudfare-staging`.
- The repository has a staging backup workflow only. The underlying backup script and manifest actor are labelled for staging, so they must not be pointed at production without a reviewed production-safe path.
- The production Clinic D1 prefix is `PT`, while the approved historical package requires `NAMO`.
- The production database is otherwise ready for planning: tenant/database active, schema `2026.10.04.16` verified, one active branch, one enabled administrator, zero patients, zero profiles, counter `0`, and no current patient-number collisions.

## Data mapping rules

| Source field | Migration use | Production rule |
| --- | --- | --- |
| `Code No.` | Historical serial | Map to `NAMO-xxxx` only after uniqueness and validity checks. |
| `Date` | Registration date | Interpret as BS under the established policy and store Gregorian `registered_on`. |
| `Patient's Name` | Patient identity label | Normalize whitespace only; never guess spelling. Required for insertion. |
| `Age` | Reported age | Store as `age_years` from 0 to 130 or `NULL`. |
| `Sex` | Reported sex | Map `M` to `male`, `F` to `female`; invalid or absent values become `NULL`. |
| `Address` | Contact address | Normalize whitespace or store `NULL`. |
| `Contact No.` | Searchable contact | Keep a valid 10-digit phone or store `NULL`. Duplicates are allowed. |
| `Remarks` | Source evidence | Preserve in migration audit evidence; do not automatically convert it into clinical data. |

System-managed fields are not sourced from the clinic spreadsheet:

- `patient_id`: generate in the target environment.
- `registration_branch_id`: bind to the verified target branch.
- `created_at`, `updated_at`: use the migration execution timestamp.
- `created_by_clinic_user_id`, `updated_by_clinic_user_id`: bind to the approved migration actor.
- `status`: `active` only for real, insertable patients.
- `row_version`: `1` on insertion.
- `patient_number`: derive from the verified historical code, not from compact row order.

## Reserved-position policy

A reserved serial position means no patient row currently occupies that patient number.

- Record the source code, intended `NAMO-xxxx` number, source location, and reason for reservation in the serial audit.
- Do not insert a placeholder active patient.
- Do not issue a reserved historical number to a newly registered patient.
- Set the post-migration live counter above the highest historical number, not at the count of imported patients.
- When corrected data arrives, insert the patient using the reserved number after verifying that it remains unused.
- A missing source code cannot be assigned a historical number until the doctor confirms it.
- A duplicated source code is a conflict, not an automatic reservation. The doctor must determine the correct number for each affected record.

## Ordered implementation checklist

### Phase 1: serial-number audit

- [x] Recompute the complete list of original `Code No.` values from the preserved source chunks.
- [x] Confirm the minimum and maximum valid historical codes.
- [x] Identify every missing code inside the historical range.
- [x] Identify every duplicated code and the records sharing it.
- [x] Identify malformed, missing, and outlier codes.
- [x] Classify each position as `ready`, `reserved`, `conflict`, or `unassigned`.
- [x] Prove that each `ready` position maps to exactly one patient.
- [x] Produce a doctor-review list containing only conflicts that require a human decision.
- [x] Record counts that reconcile back to all 1,889 unique records.

Required evidence:

- Serial audit CSV or workbook.
- Summary counts by status.
- Explicit duplicate and missing-code lists.
- Reconciliation: ready + reserved + conflict/unassigned equals 1,889 source records without double-counting.

Phase 1 result recorded 2026-10-06:

- Confirmed historical serial range: 1 through 1,887. Values 12,010 and 13,010 are outliers, not extensions of the historical range.
- Record-level reconciliation: 1,839 `ready` + 29 `reserved` + 14 `conflict` + 7 `unassigned` = 1,889 source records.
- Position-level reconciliation: 1,839 `ready` + 29 `reserved` + 7 `conflict` + 12 `unassigned` = 1,887 serial positions.
- Missing positions: 118, 366, 555, 800, 911, 1041, 1210, 1310, 1325, 1341, 1357, and 1430.
- Duplicated codes: 187, 284, 357, 480, 1235, 1867, and 1868.
- Eight source-order suggestions were identified for doctor confirmation; none were auto-corrected.
- Doctor review contains 19 decisions: eight candidate corrections, seven duplicated-code groups, and four missing positions with no adjacent-row candidate.
- Workbook reconciliation checks passed and the formula-error scan returned zero matches.
- No staging or production write was executed.

### Phase 2: authoritative migration package

- [x] Generate `patient_number` as `NAMO-` plus the zero-padded verified source code.
- [x] Keep reserved and conflicting records out of the insertable package.
- [x] Retain a source-to-target trace for every insertable row.
- [x] Preserve target-managed fields as unbound until environment binding.
- [x] Confirm required names and registration dates for every insertable patient.
- [x] Confirm phone duplicates remain allowed.
- [x] Confirm optional blanks bind as SQL `NULL`.
- [x] Confirm no allergy, complaint, treatment-plan, or fabricated medical rows are produced.
- [x] Hash the final patient package and record the hash in this document.

Phase 2 result recorded 2026-10-07: 1,839 ready patients, 50 excluded source records, 48 unused serial positions, and final frozen-package hash `744c4b2b2cfabfd63a90b4fbac65d8a91ed952a2d61e68224cc02fe0292f1106`. The two confirmed date corrections are included in this package: `NAMO-1201` is 2081-10-26 and `NAMO-1418` is 2082-04-12. The final date workbook formula-error scan returned zero matches.

### Phase 3: importer hardening

- [x] Require an explicit mode and reject unknown or unsafe write-like arguments.
- [x] Validate the exact CSV header and row width.
- [x] Validate all patient fields and system-managed blank fields.
- [x] Validate historical patient-number derivation against the serial map.
- [x] Reject duplicate generated patient numbers.
- [x] Accept reserved gaps without compacting the sequence.
- [x] Query existing target patient numbers read-only and reject collisions.
- [x] Validate the target branch is active.
- [x] Validate the migration actor is enabled and belongs to the target tenant.
- [x] Validate the target schema version.
- [x] Simulate the final counter value without writing it.
- [x] Add tests for gaps, duplicate codes, missing codes, target collisions, restart safety, and counter rules.
- [x] Run focused tests, the complete Worker suite, typecheck, and diff checks.

Phase 3 result recorded 2026-10-06: 10 focused tests and all 318 Platform Worker tests passed; TypeScript and `git diff --check` passed.

### Phase 4: isolated staging tenant

Approval gate: obtain explicit permission before creating the staging tenant or any staging resource.

- [x] Create a temporary tenant named `Namo Dental Migration Test` through the normal staging provisioning flow.
- [x] Record its staging tenant ID and Clinic D1 ID.
- [x] Verify its database is isolated from production.
- [x] Apply and verify the latest clinic schema.
- [x] Configure the staging patient-number prefix as `NAMO`.
- [x] Confirm an active default branch.
- [x] Confirm an enabled staging migration actor.
- [x] Confirm the staging patient table and counter are empty or record any existing test state.

Phase 4 result recorded 2026-10-06: staging tenant `817bd3dc-6291-4c18-83d9-d5a2fa46cb77`, Clinic D1 `stg-namo-817bd3dc6291` / `197f6c59-7060-4029-878d-859b73a2862d`, schema `2026.10.04.16`, active branch `01a2d525-74ff-4dc1-a64c-972d3dc6b6f7`, enabled actor `d1e8cab6-d531-4504-87b5-ffe6f7ef53a0`, and initial patient counter `0`.

### Phase 5: staging dry run with real staging bindings

- [x] Read the staging target metadata without writes.
- [x] Run the final package through the importer with the real staging tenant, branch, actor, prefix, and counter.
- [x] Verify zero target collisions.
- [x] Verify the expected `NAMO-xxxx` range and reserved gaps.
- [x] Verify the simulated post-migration counter.
- [x] Review all warnings and approve or block the rehearsal.
- [x] Record the report path, input hash, code revision, and result in this document.

Phase 5 result recorded 2026-10-06: real-binding dry run passed with 1,839 pending, 0 collisions, 48 reserved positions, simulated counter 1,887, and 431 rows participating in allowed shared-phone groups. Report: `namo-dental-staging-dry-run.json`. Base revision: `8456d16`; importer work remains local and uncommitted.

### Phase 6: staging rehearsal import

Approval gate: obtain explicit permission before inserting staging patients.

- [x] Capture a pre-import staging database snapshot or export.
- [x] Record pre-import patient and medical-profile counts.
- [x] Import patients in bounded, restart-safe batches.
- [x] Create only the required unverified medical-profile rows with `NULL` values.
- [x] Create no allergies, complaints, plans, appointments, payments, or clinical notes.
- [x] Stop immediately on any failed batch or unexpected count.
- [x] Set the staging counter above the highest historical number only after patient insertion succeeds.
- [x] Record inserted counts, batch results, timestamps, and code revision.

Phase 6 result recorded 2026-10-06: permission-`600` pre-import snapshot `namo-staging-preimport.sql` (SHA-256 `5f1e31e7fef544a83be506ff01e461bc6af653da53c7642acd40825cdf4d8ed4`); 1,839 patients and 1,839 blank profiles inserted in 19 batches; counter finalized at 1,887 only after exact reconciliation. Post-import no-write rerun reported 0 pending and 1,839 already applied.

### Phase 7: staging verification

- [x] Reconcile inserted patient count with the approved package.
- [x] Confirm every expected `NAMO-xxxx` number exists once.
- [x] Confirm every reserved number remains unused.
- [x] Confirm no unexpected patient numbers exist before the labelled synthetic counter test.
- [x] Confirm the counter is greater than or equal to the highest historical number.
- [x] Confirm shared phone numbers are searchable and do not violate constraints.
- [x] Confirm patients with optional `NULL` values display safely through the deployed application API.
- [x] Search representative early, middle, late, shared-phone, and sparse records through the deployed application API.
- [x] Open representative patient profiles through the deployed application API.
- [x] Create one new staging patient and verify that it receives the next safe number.
- [x] Verify no unintended clinical, finance, appointment, or audit data was created by the migration.
- [x] Record query/API evidence and any defects.
- [x] If defects appear, correct the importer and repeat the affected no-write verification before continuing.

Phase 7 result recorded 2026-10-07: final database reconciliation passed against the frozen 1,839-row package; 39 date-correction audit events exist; 48 positions remain unused; foreign-key, duplicate, orphan, and unintended-clinical-data checks passed; and the patient-number counter is safely reset to 1,887. The labelled staging-only test patient `NAMO-1888` and its blank profile were removed after counter verification. Final evidence: `namo-dental-staging-final-verification.json`. The earlier permission-`600` snapshot remains available at `namo-staging-postverification.sql`, SHA-256 `058a99fea72aa8c6def4f5661b2ca65a0b1ef16c72381d943a24cc6a0259369f`.

### Phase 8: code review and delivery preparation

- [x] Create an isolated production-migration worktree from the current `origin/production` revision.
- [x] Bring only the reviewed patient importer, migration library, focused tests, and required package command into that worktree; exclude staging provisioning/readback utilities and patient artifacts.
- [x] Add a production-safe importer mode that allowlists the exact production Control D1, Namo tenant, Namo Clinic D1, production Wrangler config, package SHA-256, and a production-only confirmation phrase.
- [x] Require an explicit dry-run/write mode and make production write mode impossible without every immutable target check and a recent verified backup.
- [x] Add tests proving staging confirmation cannot authorize production, production IDs cannot target staging, prefix mismatch blocks import, input-hash mismatch blocks import, existing patients/collisions stop the run, restart/idempotency remains exact, and production backups cannot target all tenants or staging resources.
- [x] Review all importer and backup-path changes locally.
- [x] Confirm no production credentials, patient rows, or generated reports are included in the worktree changes.
- [x] Run focused tests, full tests, typecheck, lint, production build, formatting, and `git diff --check`.
- [x] Record the passing validation totals: 18 focused operations tests, 35 clinic-web tests, 331 Platform Worker tests, typecheck, lint, production build, syntax checks, formatting, and diff checks passed.
- [x] Obtain approval before committing.
- [x] Commit the reviewed importer and tests.
- [x] Obtain approval before pushing.
- [x] Push the reviewed revision.
- [x] Decide workflow boundaries: use an environment-protected GitHub Action only for the encrypted Namo production backup; keep the patient package outside GitHub and execute the importer from the exact reviewed production revision.
- [x] The backup workflow requires immutable Namo resource allowlists, the production environment, and confirmation `BACKUP-NAMO-PRODUCTION`. The importer independently requires the frozen package hash, exact target allowlist, recent verified backup ID, and production-only write confirmation.
- [x] Confirm the exact importer commit exists on `production` before any production command uses it.

### Phase 9: production read-only preflight

- [x] Re-read the live Namo tenant and database mapping.
- [x] Verify schema status and exact expected version.
- [x] Verify the default branch is active.
- [x] Verify the candidate migration actor is enabled and linked; final actor approval remains open.
- [x] Verify the patient-number prefix: currently `PT`, an expected pre-migration blocker.
- [x] Read the live patient counter: `0`.
- [x] Count existing patients and medical profiles: `0` and `0`.
- [x] List existing patient numbers and check all proposed numbers for collisions: no existing patients and no collisions at inspection time.
- [x] Confirm no state changed between preflight and the planned maintenance window.
- [x] Run a production-target dry run with zero writes and confirm the only expected blocker before the controlled prefix change is `PT` versus `NAMO`.
- [x] Record the preliminary input hash, code revision, target IDs, counts, and blocker in `namo-production-preflight-before-prefix.json`; final expected inserts/reserved gaps/counter outcome must be recorded again after the approved prefix change.

### Phase 10: production safety gate

- [x] Implement a production-specific, environment-protected backup execution path restricted to the exact Namo tenant, production Control D1, production bucket, and production key version; execution remains separately gated.
- [x] Create a production backup/export covering the Namo Clinic D1 database and record a Cloudflare Time Travel bookmark.
- [x] Verify backup completion and record its immutable identity.
- [x] Verify the backup by hash validation and confirm restore instructions and rollback decision criteria.
- [x] Define the maintenance window and responsible operator.
- [x] Freeze the final package and verify its hash matches the approved dry run.
- [x] Present the exact expected production changes to the owner: 1,839 patients, 1,839 blank medical profiles, 48 reserved numbers left empty, counter `0` to `1,887`, and one migration audit event. The owner had already configured the empty clinic prefix to `NAMO` in the profile UI.
- [x] Obtain explicit production-write approval.

Production backup evidence: permission-`600` SQL export `namo-production-preimport-20261007T0910Z.sql`, SHA-256 `53b799cbbd478d2224ccd864f53c7d4390ff0f24219bf82598737517d8a477cc`, and Cloudflare Time Travel bookmark `00000044-00000000-000050fd-c2cd0f2eb792e45228d977be4226ff88`. The encrypted R2 workflow stopped before mutation because the production token lacked R2 write permission; the importer was therefore bound to the exact local export hash and Time Travel bookmark under the same 24-hour production gate.

### Phase 11: production migration

- [x] Confirm the target identity again immediately before execution.
- [x] Confirm the approved input hash and code revision.
- [x] Confirm the empty production clinic's patient-number prefix is `NAMO` and the counter remains `0`.
- [x] Re-run the final production dry run; require 1,839 pending, 0 already applied, 0 collisions, 48 reserved positions, and simulated counter `1,887`.
- [x] Import the patient-only package in bounded, restart-safe batches.
- [x] Stop automatically on target mismatch, collision, constraint failure, unexpected count, or batch failure.
- [x] Create only required unverified medical-profile rows.
- [x] Update the patient counter only after all approved patients are inserted successfully.
- [x] Record every batch result and the final write count.

### Phase 12: production verification

- [x] Reconcile production patient counts against the approved package and pre-import baseline.
- [x] Verify every inserted patient number exactly once.
- [x] Verify every reserved position remains empty.
- [x] Verify the live counter is positioned above the historical range; the clinic owner will confirm the next normal registration in the UI.
- [ ] Verify representative patients in the production UI.
- [x] Verify shared phones and optional `NULL` values.
- [x] Verify no unintended tables or workflows received data.
- [x] Record final query evidence, timestamps, code revision, and backup identity. Authenticated UI evidence remains pending owner sign-in.
- [ ] Obtain owner acceptance before declaring the migration complete.

### Phase 13: correction batch for reserved positions

- [ ] Send the doctor the reserved/conflicting record list.
- [ ] Receive corrected source information with the intended historical code.
- [ ] Validate each corrected record under the same field rules.
- [ ] Confirm its reserved `NAMO-xxxx` number remains unused.
- [ ] Dry-run the correction batch against the target.
- [ ] Obtain explicit approval for the correction write.
- [ ] Insert corrected patients into their reserved positions.
- [ ] Reconcile and record the completed reservations.

## Approval boundaries

The following are separate approvals. Approval for one does not imply approval for another:

1. Create a temporary staging tenant.
2. Write patient data to the staging tenant.
3. Commit local code changes.
4. Push code changes.
5. Create or change a GitHub Actions workflow.
6. Create a production backup.
7. Write patient data to Namo production.
8. Insert later correction batches.

Read-only inspection and local validation do not grant permission for external writes.

## Stop conditions

Stop the migration and report the evidence if any of these occur:

- Target tenant, database, branch, actor, schema, prefix, or counter differs from the approved preflight.
- The final package hash differs from the approved dry run.
- A proposed patient number already exists unexpectedly.
- A source code maps to more than one patient.
- A required field becomes unavailable.
- A batch writes an unexpected number of rows.
- A foreign-key, unique, check, or schema constraint fails.
- The backup cannot be verified.
- The application displays a migrated patient incorrectly during verification.
- Any operation would require copying the entire staging database into production.

## Completion definition

The migration is complete only when:

- All approved historical patients are present exactly once under the intended `NAMO-xxxx` numbers.
- Reserved positions remain available for unresolved patients.
- The patient counter safely issues numbers after the historical range.
- Required medical-profile behaviour is valid without invented clinical facts.
- Database counts and application views are reconciled.
- Backup and rollback evidence is recorded.
- No unintended staging identifiers, users, configuration, test records, or unrelated tables were copied to production.
- The owner accepts the production verification evidence.

## Final outcome

Production import and database verification are complete. The frozen 1,839-row package was inserted in 19 restart-safe batches. Exact field reconciliation reported 1,839 matches, zero mismatches, and zero extras; the post-import dry run reported 0 pending and 1,839 already applied. Production contains 1,839 blank medical profiles, zero foreign-key errors, no duplicate or invalid patient numbers, counter 1,887, and no unintended clinical or financial rows. Fifty source records remain excluded for later doctor correction. Clinic-owner authenticated UI acceptance and later correction batches remain open.

## Evidence log

Add dated entries here as work proceeds.

- 2026-10-05: Prepared 1,858 currently usable records; separated 31 records; production unchanged.
- 2026-10-05: Local synthetic dry run passed for 1,858 records with zero errors and zero database writes.
- 2026-10-05: Full Platform Worker suite passed with 312 tests; TypeScript check passed.
- 2026-10-05: Read-only production Control D1 discovery verified the current Namo tenant/database relationship and schema status; query metadata reported zero rows written.
- 2026-10-06: Confirmed that historical serial positions must be preserved and incomplete positions reserved rather than filled with fake active patients.
- 2026-10-06: Completed Phase 1 serial audit. All 1,889 source records and all 1,887 serial positions reconcile; 19 doctor decisions remain. Workbook and three supporting CSVs were generated locally; no database write occurred.
- 2026-10-07: Finalized the ready portion of the register in the isolated staging tenant. The frozen 1,839-row package includes the confirmed corrections for NAMO-1201 and NAMO-1418; 39 audited date corrections and eight retained late-entry dates were reconciled. The synthetic counter test fixture was removed, the counter reset to 1,887, and final database verification passed. The 50 unresolved source records remain untouched with their historic positions protected.
- 2026-10-07: Re-ran read-only production discovery. Namo production remains active and schema-current with one active branch, one enabled administrator, zero patients, zero medical profiles, zero collisions, counter `0`, and prefix `PT`; all queries reported zero rows written. Confirmed that the importer and backup automation are staging-restricted and are not yet present as an approved production migration path.
- 2026-10-07: Created isolated worktree `/home/master-x/Desktop/fewa_demo/dental-saas-namo-production-migration` on branch `codex/namo-production-migration-20261007` from `origin/production` commit `01997f0`. Added an exact-target staging/production migration policy, production-only confirmation and recent verified-backup gate, controlled Namo prefix command, production Namo backup workflow, and safety tests. Production preflight failed only on the expected `PT` versus `NAMO` prefix mismatch; the separate prefix dry run passed with zero writes. All 18 focused operations tests, 35 clinic-web tests, 331 Platform Worker tests, typecheck, lint, production build, syntax, formatting, and diff checks passed. No backup, prefix change, import, commit, push, or production write was performed.
- 2026-10-07: Merged reviewed migration tooling through PRs #6, #8, and #10. PRs #7 and #9 synchronized the workflow definitions to the repository default branch. The encrypted R2 backup workflow stopped safely because the production token lacked R2 write permission. Captured a full permission-`600` D1 SQL export and Time Travel bookmark, bound their exact identities into the 24-hour production authorization gate, and passed 19 focused operations tests and 332 Platform Worker tests.
- 2026-10-07: Immediate production dry run passed with 1,839 pending, zero collisions, 48 reserved positions, and simulated counter 1,887. Imported 1,839 patients plus 1,839 blank profiles in 19 batches. Post-import dry run reported 0 pending and 1,839 already applied. Exact all-field comparison reported 1,839 matches, zero mismatches, and zero extras. Database checks found zero duplicate/invalid patient numbers, zero orphan profiles, zero invented profile facts, zero foreign-key failures, and zero unrelated clinical or finance rows. Public frontend and Worker health checks returned HTTP 200; authenticated UI acceptance remains pending owner sign-in.
