# DEN-0030 — Connect Mobile Patients to doctor data

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-12 |
| Updated | 2026-11-13 |

## Problem

The mobile Patients screen and its patient-detail sections are populated with sample data. Clinic D1 has no direct patient-owner staff field, and appointment diary rows intentionally have no patient ID.

## Desired outcome

The signed-in doctor can browse and open only patients connected to their clinic staff identity through an explicit clinical relationship, with each patient-detail request checked by the Worker.

## Scope

- Use cases assigned through `chief_complaint_case_doctors.staff_id` as the initial patient inclusion rule; de-duplicate patients with multiple assigned cases.
- Return patient detail only after the Worker confirms the doctor’s active linked staff ID has an eligible case relationship to that patient.
- Connect Mobile Patients profile, complaints, notes, timeline, treatment, charts, imaging, prescriptions, and follow-up sections to their existing Clinic D1 reads where currently supported.
- Define safe handling for patient sections without a doctor-scoped read projection before exposing them.
- Replace hardcoded patient/sample-detail data with real data and standard loading, empty, error, retry, and pagination states.
- Reuse DEN-0028 doctor-clinic resolution and DEN-0029 case-scope semantics.
- Historical visibility: an active patient remains eligible when the linked staff ID has an explicit case assignment, including completed or closed cases. Inactive patients remain excluded; every read still revalidates the current profile, clinic link, tenant, schema, and active staff row.
- Multi-clinic presentation: show a clinic chip filter only (no `All`), default to the first clinic in the server-provided clinic order each time Patients opens, and keep patients with the same name or ID separate across clinic databases. Patient list cards show only the patient name and date; omit the patient number, assigned-case count, latest case title, decorative list number, and repeated clinic badge. Opening a patient replaces the Patient Record tabs and bottom navigation with the full patient detail page; the detail back button returns to the list.
- Patient directory: show a clear Patients heading, clinic filter, patient-name search, result count, and compact patient rows. Search is debounced and applied by the Worker across the full paginated list while retaining the active staff/clinic scope; search does not rely only on rows already loaded in the browser.
- Temporary navigation direction (2026-11-13): hide Patients from the bottom navigation for now and keep Cases visible. Retain the Patients page and detail implementation so it can be brought back later without rebuilding it.

- Navigation: Patients is an independent bottom-navigation destination. Cases has its own separate destination; there is no combined Patient Record page or Patients/Cases tab switcher.

## Out of scope

- Email OTP, email verification, invitations, or doctor acceptance of the current clinic link.
- Inferring patient relationships from matching appointment names or phone numbers.
- Adding a patient primary-doctor column unless the product later requires ownership independent of cases.
- Patient edits, clinical writes, billing access, or finance-ledger exposure in this read-only ticket.
- Remote migrations/deployment and changes to Home, Schedule, Cases, or Earnings data workflows beyond the shared navigation split.

## Acceptance criteria

- [x] The patient list contains only active patients with an eligible case assignment for the authenticated linked staff ID.
- [x] Every patient-detail route rechecks patient/case scope; knowing a patient ID alone grants no access.
- [x] Patient identity and clinical detail are loaded from Clinic D1; appointment text is never used as a patient link.
- [x] A patient related to multiple cases appears once in the list and only authorized case-related detail is shown.
- [x] Billing data is not returned by the doctor mobile API under this ticket; imaging private links/bytes remain unavailable in mobile.
- [x] No email OTP or verification flow is added.
- [x] Relevant authorization and data-model documentation is updated; no remote changes occur.
- [ ] Patients shows a clinic-only filter defaulting to the first clinic on each module open; each patient result and detail retains its clinic identity without cross-clinic merging.
- [x] Patient list cards show the patient name and date without patient code, case count/title, list number, or repeated clinic badge.
- [x] Opening patient detail hides the Patient Record heading, Patients/Cases tabs, and bottom navigation until returning to the patient list.
- [x] Patients is hidden from the visible bottom navigation for now; Cases remains available there, and the Patients page code/data flow is retained.
- [ ] Patient-name search returns matching eligible patients across pagination and remains restricted to the selected clinic and linked doctor staff ID.
- [ ] Patients list and patient detail show content-shaped skeletons while their data loads.

## Impact and dependencies

- Frontend: `apps/mobile-view` Patients list and detail tabs.
- Backend/API: doctor-scoped patient search, relationship checks, and bounded detail reads.
- Data/migrations: no patient-owner migration in the initial scope; case relationships already use staff IDs.
- Authorization/security: depends on DEN-0028 and DEN-0029; clinical and media reads must enforce the same patient scope.
- Operations/deployment: no remote migration or deployment requested.
- Documentation: patient-care data model and doctor-profile access architecture.
- Dependencies or decisions: DEN-0028 doctor-clinic resolver; DEN-0029 case scope. Initial patient cohort is based on assigned cases.

## Implementation plan

1. Use active patients with any explicit case assignment for the linked staff ID, preserving historical access for completed or closed cases.
2. Add doctor-scoped patient search/detail reads and per-section authorization checks.
3. Connect Mobile Patients list and supported detail sections; omit unsupported/unauthorized sections safely.
4. Verify direct-ID access denial, tenant isolation, de-duplication, and pagination locally.

## Verification

Local checks passed before PR: `npm run typecheck`, `npm run lint`, `npm test` (107 Clinic Web and 477 Worker tests), `npm run build:staging`, and `git diff --check`. PR #62 merged to `cloudfare-staging` at `6c39a0f1cc5293455130fdac18231bd7232407fc`. Worker deployment run [#43301131298](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301131298) and frontend deployment run [#43301401664](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301401664) succeeded. The staging Worker health endpoint and frontend root/module asset return HTTP 200; the unauthenticated Cases route correctly returns HTTP 401. Signed-in doctor data acceptance remains pending.

- 2026-11-13 — Local browser review at `http://localhost:3003/`: Patients cards show only the patient name, date, and Detail action; clinic filters remain above the cards. Opening Patient Detail hides the Patient Record heading, Patients/Cases tabs, and bottom navigation; Back to patients restores them. No business-record write was made; no automated suite was run for this presentation-only change.
- 2026-11-13 — Split Patients and Cases into independent bottom-navigation pages and added a debounced, server-side patient-name query scoped through the existing doctor/clinic resolver. `npm run typecheck`, `npm run lint`, mobile JavaScript syntax checks, and `git diff --check` passed. Automated tests and browser acceptance were not run; no remote changes or deployment occurred.

## Delivery record

- Code status: Original data integration is merged and deployed to staging; the clinic filter and refined patient list/detail presentation are in progress locally
- Commits: `d89bf96` implementation; staging merge commit `6c39a0f1cc5293455130fdac18231bd7232407fc`
- Pull request: [#62](https://github.com/Business-It-Partners/dental-saas/pull/62), merged to `cloudfare-staging`
- Staging: Worker and frontend deployed on 2026-11-13 Kathmandu time; both deployment workflows succeeded
- Production: Not requested / Not deployed

## Status history

- 2026-11-12 — Proposed: created as a separate bottom-navigation module ticket. Email OTP/verification is explicitly excluded for now.
- 2026-11-12 — Ready: user authorized implementing the remaining mobile-module tickets together on the existing DEN-0028 worktree and feature branch, with integration/deployment after the batch. Historical case assignments, including completed/closed cases, preserve doctor access to an active patient's longitudinal record.
- 2026-11-12 — In Progress: began patient-scoped reads after the Cases relationship contract; all detail routes will recheck the doctor's active case relationship.
- 2026-11-12 — Verification: patient listing/detail, case-scoped notes and prescriptions, scoped charts/follow-ups, and unsupported imaging/billing handling are implemented; automated local checks passed. Authenticated staging acceptance is pending.
- 2026-11-13 — Deployment: PR #62 was merged; staging Worker and frontend deployment workflows succeeded. Signed-in doctor acceptance remains pending.
- 2026-11-13 — User approved a multi-clinic presentation extension on the shared DEN-0028 worktree and feature branch. Added the clinic-only filter, first-clinic default, clinic identity, and tenant-specific patient identity to the scope. Implementation is in progress.

- 2026-11-13 — User approved combining Patients and Cases under the Patients bottom-navigation item, with internal tabs ordered Patients then Cases; the existing module content is retained.
- 2026-11-13 — User refined patient list cards to show only the patient name and date, without patient identifiers, case summaries, decorative numbers, or repeated clinic badges. Patient detail should take over the full page and hide the parent tabs and bottom navigation.
- 2026-11-13 — User replaced the combined Patients/Cases navigation direction and approved distinct Patients and Cases bottom-navigation destinations, followed by a Patients-page renovation.
- 2026-11-13 — User asked to temporarily hide Patients from bottom navigation and leave Cases visible; patient-page implementation remains in place.
- 2026-11-13 — Source check confirms the Patients nav button is hidden, Cases remains in the four-item bottom navigation, and patient-page code/data flow remains in place. No automated tests or browser verification were run for this small presentation change.

## Remaining work

- Complete scoped search and authenticated read-only staging acceptance with a linked doctor account; confirm patient assignment scope and that billing/private imaging remain unavailable.
