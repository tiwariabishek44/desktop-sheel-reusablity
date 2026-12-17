# DEN-0001 — Create a follow-up from the main Follow-ups page

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-10-12 |
| Updated | 2026-10-12 |

## Problem

Doctors can already schedule follow-ups while recording clinical work and from an individual patient's details, but they cannot create one directly from the main Follow-ups page. This is inconvenient when an existing or older patient needs a recall and the doctor is already working from the clinic-wide follow-up queue.

## Desired outcome

A doctor can start from the main Follow-ups page, find an existing patient, allocate an active doctor, enter the follow-up date, time, and reason, and save the follow-up without opening Work Entry or the patient's detail drawer. The saved record must use the same tenant-safe follow-up workflow and appear in the existing follow-up queue and patient history.

## Scope

- Add a clear `Create follow-up` action to the main Follow-ups page.
- Open a create-follow-up modal from that action.
- Provide existing-patient search by patient name or phone, following the established Work Entry patient-search interaction.
- Require an explicit patient selection rather than treating free-typed search text as a patient.
- Allow the user to select an active doctor for the follow-up.
- Capture the follow-up date, time, and reason using the application's existing date/time controls and follow-up terminology.
- Submit through the existing tenant-scoped follow-up creation contract where it is sufficient.
- Refresh the relevant Follow-ups page list, bucket/count summary, and selected date state after a successful creation so the result is visible without a full browser reload.
- Ensure the created follow-up is also present in the selected patient's follow-up history.
- Provide clear loading, validation, success, and failure behavior, including protection from duplicate submission.
- Preserve the existing Work Entry and Patient Details follow-up creation paths.

## Out of scope

- Creating or registering a new patient from the follow-up modal.
- Changing the meaning of the existing follow-up statuses or queue buckets.
- Bulk follow-up creation, recurring follow-ups, reminders, notifications, or calendar/appointment creation.
- Redesigning the entire Follow-ups page.
- Super Admin changes.
- Further redesign or expansion beyond the approved create-follow-up workflow.

## Acceptance criteria

- [x] The main Follow-ups page displays an accessible `Create follow-up` action for an authorized clinic user.
- [x] Activating the action opens a modal that supports searching existing patients by name or phone.
- [x] Search results show enough non-sensitive identity information to choose the correct patient, and a result must be explicitly selected before submission.
- [x] The modal allows selection of an active doctor and entry of the follow-up date, time, and reason.
- [x] Required-field validation is clear and submission is unavailable while the form is invalid or already saving.
- [x] Saving creates exactly one tenant-scoped follow-up through the existing idempotent API flow.
- [x] A successful save closes or resets the modal and refreshes the applicable follow-up list and summary counts without a full browser reload.
- [x] The new follow-up appears both in the clinic-wide Follow-ups workflow and in the patient's follow-up history.
- [x] API or network failure leaves the form recoverable and shows a useful message without creating a duplicate record.
- [x] Existing follow-up creation from Work Entry and Patient Details continues to work.
- [x] Relevant frontend and Worker tests cover patient selection, doctor allocation, validation, successful creation, failure behavior, tenant isolation, and duplicate-submit protection.
- [x] Maintained documentation is updated only if implementation changes a durable workflow or service boundary.

## Impact and dependencies

- Frontend: Main Follow-ups page, create modal, existing-patient search, active-doctor selection, list/count refresh, and focused UI tests.
- Backend/API: Reuse `POST /v1/follow-ups` and existing patient/staff query contracts where sufficient; make only bounded contract changes discovered as necessary during implementation.
- Data/migrations: None expected; the current follow-up record already supports patient, requested doctor, due date/time, and reason.
- Authorization/security: Preserve clinic authentication, tenant-bound patient lookup, active-doctor validation, and the existing follow-up capability boundary. Do not expose patients from another tenant.
- Operations/deployment: Normal staging validation before any separately authorized production deployment.
- Documentation: No architecture change is expected. Update maintained user/workflow documentation only if the final behavior requires it.
- Dependencies or decisions: Reuse the established Work Entry patient-search experience and the existing follow-up creation API rather than introducing a second follow-up model.

## Implementation plan

1. Inspect the current Follow-ups page composition, Work Entry patient search, active-doctor source, and existing create-follow-up modal/API.
2. Add the page-level action and a focused modal that reuses shared controls and existing query/API behavior.
3. Connect successful creation to the page's current list, bucket, date, and summary refresh behavior.
4. Add focused frontend tests and adjust existing Worker tests only if a bounded API change is required.
5. Run relevant typecheck, lint, tests, and local build; then record actual evidence before moving the ticket forward.

Implementation completed without a backend or migration change. The main Follow-ups page now owns a create action and focused modal, while `ClinicCareWorkspace` supplies the existing tenant-bound patient search, active-doctor references, and `POST /v1/follow-ups` command. Successful creation reloads the queue and opens the saved due date.

## Verification

- `npm run typecheck` — passed for clinic web and platform Worker.
- `npm run lint` — passed with zero warnings.
- `npm test` — passed: 56 clinic-web tests and 398 platform-Worker tests.
- `npm run build:staging` — passed with the staging environment flavour.
- Focused create-form model coverage — 7 tests passed for payload construction, optional time, explicit patient/doctor requirements, date validation, and reason validation.
- Local staging-flavour browser validation at `http://localhost:3000/clinic?tab=followups` — existing authenticated clinic session loaded; create action and accessible modal rendered; directory-wide patient search returned bounded suggestions; keyboard selection, active-doctor allocation, date/time selection, required reason, enabled-state validation, cancellation, desktop layout, 390px no-overflow layout, and zero browser console errors were verified. The final medical-record submission was intentionally not made during local UI inspection.
- Hosted staging validation at `https://cloudfare-dental-saas-staging.web.app/clinic?tab=followups` — the deployed create action, modal, bounded patient search, active-doctor selection, and zero browser console errors were verified. No patient record was submitted during the UI inspection.
- Production validation at `https://sajilo-dental-saas-prod.web.app/clinic?tab=followups` — the live create action and modal rendered with patient selection, active-doctor allocation, date, optional time, and reason controls, with zero browser console errors. The modal was cancelled without submitting, so the verification did not create or change production patient data.

## Delivery record

- Code status: Released to production
- Commit: `530fde5` (`feat(follow-ups): create recalls from worklist`)
- Staging pull request: https://github.com/Business-It-Partners/dental-saas/pull/47 — merged as `48964ca83d0753c267574fa40078747b57f2da82`
- Production pull request: https://github.com/Business-It-Partners/dental-saas/pull/48 — merged as `1ba4d66d7e08a5c4ea40a9e130914069b78972ad`
- Staging: deployed and verified — https://github.com/Business-It-Partners/dental-saas/actions/runs/38217005443
- Production: deployed and verified — https://github.com/Business-It-Partners/dental-saas/actions/runs/38217488843

## Status history

- 2026-10-12 — Proposed: ticket created from the doctor-requested main Follow-ups page workflow.
- 2026-10-12 — Ready: the user approved implementation, staging validation, and production delivery.
- 2026-10-12 — In Progress: implementation started from the current staging branch.
- 2026-10-12 — Verification: frontend implementation and local staging-flavour checks passed; staging deployment and hosted acceptance remain.
- 2026-10-12 — Done: staging and production promotions completed; hosted staging and non-mutating production UI verification passed.
- 2026-11-15 — Local display follow-up: Last visit dates in the Follow-ups list and details now use the Nepali date formatter, matching Due. Rebuilt the Follow-ups package and staging Browser Edition assets; no deployment was requested.

## Remaining work

- None for the approved scope.
