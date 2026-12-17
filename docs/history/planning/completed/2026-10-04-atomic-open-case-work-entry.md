# Atomic Open-case Work Entry

## Purpose and observable outcome

An existing open case keeps treatment plans, odontogram changes, canal readings,
periodontal readings, prescriptions, lab requests, follow-up, payment, completed
stages, and case disposition as browser draft state until the clinician performs
the final Work Entry save. One idempotent Worker command validates dependencies
and commits the tenant-local D1 facts together. Private radiograph bytes remain a
separate R2 upload lifecycle.

## Verified starting facts

- Working branch: `codex/staging-work-20261003`, tracking `origin/cloudfare-staging` at `0a947b6`.
- Production and staging currently save canal readings immediately through
  `POST /v1/patients/:patientId/canal-measurements`.
- A first canal save may currently create its treatment plan before final Work
  Entry completion.
- `/v1/work-entry/commit` currently batches stage completion, periodontal data,
  prescription, lab orders, follow-up, and optional case closure, while plans,
  odontogram, canal, and payment use separate frontend calls.
- Canal sessions currently require `recorded_by_staff_id`; completed-stage
  clinicians are already recorded in
  `chief_complaint_treatment_protocol_stage_completed_doctors`, and the clinic
  user remains available for audit attribution.
- Existing uncommitted user-requested UI changes cover the dark logo panel,
  larger logo artwork, stage-cost replacement input, disabled browser patient
  search history, and a stable appointment Action column.

## Scope

- Make the Open-case Canal drawer state-only until final save.
- Remove the canal-specific responsible-doctor requirement from new writes while
  preserving historical values.
- Extend the Work Entry commit contract with new treatment plans, odontogram
  changes, canal sessions, and optional authorised patient payment.
- Resolve new plan identifiers inside the Worker so canal sessions can refer to
  plans created by the same command.
- Persist the expanded command in one Clinic D1 batch with one command receipt.
- Preserve private media as a separate Worker-authorised R2 lifecycle.
- Update tests, product/context documentation, schema expectation, and an ADR.
- Commit, push, and deploy only the `cloudfare-staging` environment.

## Explicit exclusions

- No production branch, production deployment, or production database change.
- No destructive rewrite of historical canal sessions.
- No change to standalone Patient Record chart/canal commands.
- No attempt to include R2 object bytes in the D1 Work Entry command.

## Boundaries affected

- Frontend: `CaseEntryView`, `WorkEntryWorkspace`, Work Entry API/types.
- Backend: Work Entry route/parser/service and patient-care types.
- Data: additive Clinic D1 v2 tables making canal recorder attribution optional while preserving historical rows.
- Security: payment inside Work Entry still requires
  `patient_payments.collect`; all other commit behavior requires
  `work_entry.access`.
- Operations: staging schema upgrade and Worker/frontend deployment.

## Milestones and validation

- [x] Define the expanded contract and architecture decision.
- [x] Add migration and update expected Clinic D1 schema.
- [x] Implement and test Worker parsing, validation, idempotency, and D1 batch.
- [x] Convert Open-case frontend to a single final mutation, leaving media separate.
- [x] Run targeted tests, `npm run typecheck`, `npm run lint`, `npm test`, and
  `npm run build:staging`.
- [x] Commit and push to `origin/cloudfare-staging`.
- [x] Verify successful staging Worker workflow and health.
- [x] Deploy and verify the staging frontend.

## Decisions and discoveries

- Additive v2 canal tables make `recorded_by_staff_id` nullable while copying
  historical sessions intact. New Work Entry canal sessions use stage-doctor
  participation plus `created_by_clinic_user_id` audit attribution.
- The payment field is accepted only when the actor also has
  `patient_payments.collect`.
- Media remains separate because D1 cannot transactionally include the R2 byte
  transfer; its metadata lifecycle continues through the media service.

## Safety and rollback

- Migration `0016` is additive/relaxing and retains all historical data.
- The Worker must deploy after the migration and before the frontend uses the
  expanded payload.
- Old frontend calls remain compatible with optional new fields.
- Rollback can restore the previous Worker/frontend without deleting the v2
  tables; new v2-only sessions require the deployed reader to remain on the
  compatible version or be reconciled before an older Worker is restored.

## Final outcome

Implemented in application commit `63b20b6ec7f19b530f7ea4c0bac02ab3ab56555e`
and deployed only to `cloudfare-staging` on 2026-10-04. Migration/seed run
`37178798674` upgraded all 8 active staging tenants before Worker run
`37178887088`; frontend run `37178938183` then deployed the matching source SHA.
Automated typecheck, lint, tests (330 passing), local build, staging build, fresh
SQLite migration validation, and live HTTP/health checks passed. Authenticated
human UI acceptance remains the release gate before any separately authorised
production reconciliation.
