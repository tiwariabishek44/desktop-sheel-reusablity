# DEN-0029 — Connect Mobile Cases to doctor data

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-12 |
| Updated | 2026-11-13 |

## Problem

The mobile Cases screen uses sample case and treatment-progress records. Clinic D1 already relates cases and completed stages to stable staff IDs, but the doctor-profile API does not expose doctor-scoped case data.

## Desired outcome

The signed-in doctor can read the cases they attend and the related treatment progress from their linked clinic, without seeing unrelated clinic cases.

## Scope

- Add doctor-authorized, read-only case list and detail projections using `chief_complaint_case_doctors.staff_id` as the case relationship.
- Show completed-stage attribution from `chief_complaint_treatment_protocol_stage_completed_doctors` where the case detail requires it.
- Replace the Mobile Cases fixtures with real data and handle loading, empty, error, retry, and pagination states.
- Reuse the doctor-clinic resolver and tenant selection established by DEN-0028; recheck the active staff link for each request.
- Add an index for completed-stage doctor lookups only if the query requires one.
- The original mobile-module batch was implemented on `feature/DEN-0028-mobile-schedule`; this ticket-specific card-presentation follow-up is isolated on `feature/DEN-0029-mobile-case-cards` from the latest `origin/cloudfare-staging`.
- Multi-clinic presentation: show a clinic chip filter only (no `All`), default to the first clinic in the server-provided clinic order each time Cases opens, and do not merge records across clinic databases. Compact case list cards use the patient name as the primary line and the case title as secondary text, capitalizing its first letter for display even when the API returns lowercase text. Cards omit the patient number and repeated clinic badge. Opening a case replaces the Patient Record tabs and bottom navigation with the full case detail page; the detail back button returns to the case list. Case detail shows patient identity without repeating the clinic filter as a chip.
- Each Case card shows its case-status chip in the upper-right corner. The opened date stays on its own line below the patient name and case title.

- Navigation: Cases is an independent bottom-navigation destination, separate from Patients. There is no combined Patient Record page or internal Patients/Cases tab switcher.
- Cases-page renovation: retain the page heading and clinic-only filter; add a compact overview with doctor-scoped in-progress and completed totals, plus only In progress / Completed status chips, defaulting to In progress each time Cases opens. Completed includes database statuses `completed` and `closed`, while each case card continues to show its exact status. Apply the Home/Schedule violet surfaces, hierarchy, and action style to the list and case detail. Treat each case as its chief complaint and make that complaint the primary detail content; present its related treatment protocols as a vertical list of single-open accordion tiles. Collapsed tiles show the protocol name once in `Protocol – Tooth N` format, then `Stages complete` with its `X of Y` count immediately beside it; expanding a tile reveals its status, treatment area, and all stages, including completion dates/check marks and pending stages. Keep visual progress bars out. Show opened/closed dates and an outcome note when recorded; keep raw case UUIDs out of the display.

## Out of scope

- Email OTP, email verification, invitations, or doctor acceptance of the current clinic link.
- Case creation, treatment changes, stage completion, prescriptions, or any other write action.
- Changes to the existing clinic user case workflows or patient ownership schema.
- Remote migrations/deployment, changes to Home, Schedule, Patients, or Earnings data workflows, or expansion beyond the current doctor-scoped Cases read flow.

## Acceptance criteria

- [x] The case list includes only cases related to the authenticated doctor's linked staff ID in the selected linked clinic.
- [x] Case detail requests independently enforce the same patient/case scope; a guessed case ID cannot reveal another doctor's case.
- [x] Case and completed-stage doctor relationships are read by stable staff IDs, not doctor names.
- [x] Existing case and treatment statuses are rendered accurately, with no fixture records or unsaved local-only completion toggles.
- [x] Clinic data from another tenant or a revoked/inactive doctor link is never returned by the server-side clinic resolver and scoped queries.
- [x] No email OTP or verification flow is added.
- [x] Relevant API/data-model documentation is updated; only local changes are made.
- [ ] Cases shows a clinic-only filter defaulting to the first clinic on each module open; results stay scoped to that clinic, and case detail does not repeat the clinic as a chip.
- [x] Compact case list cards use patient name as primary text and case title as secondary text, with an initial capital, no patient number, and no repeated clinic badge.
- [x] Each Case card shows the case-status chip at the upper right and the opened date on a separate line.
- [x] Opening case detail hides the Patient Record heading, Patients/Cases tabs, and bottom navigation until returning to the case list.
- [x] Cases opens from its own bottom-navigation destination, separate from Patients; the combined Patient Record heading and internal Patients/Cases tabs are removed.
- [ ] Cases list and case detail show content-shaped skeletons while their data loads.
- [ ] Cases shows only In progress and Completed status filters, with In progress active whenever the page opens; both filters show accurate clinic-scoped totals and include the full matching result set, with Completed grouping `completed` and `closed` statuses.
- [ ] Cases list and full-page detail use the Home/Schedule visual hierarchy and brand-violet action styles; case detail leads with the chief complaint and shows its related protocols as a vertical, single-open accordion list. Collapsed rows show protocol name, tooth, and completed/total stage count; expanded rows show status, treatment area, and stages with completion dates/check marks or pending state. Include the available case dates/outcome information and no visual progress bars.

## Impact and dependencies

- Frontend: `apps/mobile-view` Cases list and detail.
- Backend/API: doctor-scoped case read projections and per-case authorization.
- Data/migrations: existing `chief_complaint_case_doctors` relationship; existing case-doctor index; optional completed-doctor index.
- Authorization/security: depends on DEN-0028 doctor-clinic resolver; enforce link and case relationship server-side.
- Operations/deployment: no remote migration or deployment requested.
- Documentation: patient-care data model and doctor-profile access architecture.
- Dependencies or decisions: DEN-0028; case attendees are the agreed initial meaning of “my cases.”

## Implementation plan

1. Define the case list fields and pagination using existing patient-care projections.
2. Add doctor-authorized case list/detail reads with staff-ID filtering.
3. Connect the Mobile Cases screen and remove its fixtures.
4. Verify scope, cross-tenant isolation, and read-only behavior locally.

## Verification

Local checks passed before PR: `npm run typecheck`, `npm run lint`, `npm test` (107 Clinic Web and 477 Worker tests), `npm run build:staging`, and `git diff --check`. PR #62 merged to `cloudfare-staging` at `6c39a0f1cc5293455130fdac18231bd7232407fc`. Worker deployment run [#43301131298](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301131298) and frontend deployment run [#43301401664](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301401664) succeeded. The staging Worker health endpoint and frontend root/module asset return HTTP 200; the unauthenticated Cases route correctly returns HTTP 401. Signed-in doctor data acceptance remains pending.

- 2026-11-13 — Local staging-flavor browser review at `http://localhost:3003/`: the authenticated Cases list rendered API title `pain` as `Pain`, showed patient names without patient numbers, and omitted repeated clinic badges while keeping the clinic filter. Root, static assets, and proxied Worker health returned HTTP 200. No business-record write was made; no automated suite was run for this presentation-only change.
- 2026-11-13 — Local browser review: opening Case Detail now fills the screen and hides Patient Record, the Patients/Cases tabs, and bottom navigation; Back to cases restores the list shell. Treatment details render in the full-page view.
- 2026-11-13 — User refined Case cards: reduce their height and make the patient name primary, followed by the case title.

## Delivery record

- Code status: Original data integration is merged and deployed to staging; the multi-clinic filter, refined cards, case status filtering/counts, and full-page details are in progress locally
- Commits: `d89bf96` implementation; staging merge commit `6c39a0f1cc5293455130fdac18231bd7232407fc`
- Pull request: [#62](https://github.com/Business-It-Partners/dental-saas/pull/62), merged to `cloudfare-staging`
- Staging: Worker and frontend deployed on 2026-11-13 Kathmandu time; both deployment workflows succeeded
- Production: Not requested / Not deployed

## Status history

- 2026-11-12 — Proposed: created as a separate bottom-navigation module ticket. Email OTP/verification is explicitly excluded for now.
- 2026-11-12 — Ready: user authorized implementing the remaining mobile-module tickets together on the existing DEN-0028 worktree and feature branch, with integration/deployment after the batch.
- 2026-11-12 — In Progress: began the doctor-scoped Cases implementation after DEN-0028 established the clinic/staff resolver and Schedule API.
- 2026-11-12 — Verification: list/detail projections, stage attribution, pagination, and UI states are implemented on the shared batch branch; automated local checks passed. Authenticated staging acceptance is pending.
- 2026-11-13 — Deployment: PR #62 was merged; staging Worker and frontend deployment workflows succeeded. Signed-in doctor acceptance remains pending.
- 2026-11-13 — User approved a multi-clinic presentation extension on the shared DEN-0028 worktree and feature branch. Added the clinic-only filter, first-clinic default, and clinic identity to the scope. Implementation is in progress.
- 2026-11-13 — User refined Case list cards: capitalize the first letter of case titles even when API text is lowercase, omit patient numbers and repeated clinic badges. The clinic filter and case-detail identity remain.
- 2026-11-13 — User requested a status chip in the upper-right of each Case card; the opened date remains separate from the status.
- 2026-11-13 — Added the case-status chip in the upper-right of each Case card and confirmed open/completed states in the refreshed local browser preview.
- 2026-11-13 — User requested case detail take over the full screen; hide the Patient Record heading, module tabs, and bottom navigation while detail is open.

- 2026-11-13 — User approved combining Patients and Cases under the Patients bottom-navigation item, with internal tabs ordered Patients then Cases; the existing module content is retained.
- 2026-11-13 — User replaced the combined Patients/Cases navigation direction and approved distinct Patients and Cases bottom-navigation destinations.
- 2026-11-13 — Cases now has its own bottom-navigation page. `npm run typecheck`, `npm run lint`, mobile JavaScript syntax checks, and `git diff --check` passed; no automated tests, browser acceptance, or deployment were run.
- 2026-11-13 — User approved a full Cases list and detail renovation matching the Home/Schedule hierarchy, with In progress and Completed status filters. Added staff-scoped totals and status filtering; Completed groups database statuses `completed` and `closed` while cards retain the underlying label.
- 2026-11-13 — Fixed Case Detail loading overlap: the detail grid styles overrode the HTML `hidden` attribute, exposing stale case/protocol content beside the loading skeleton. Hidden detail sections and the state panel now remain hidden, and detail content is rendered before the skeleton is cleared and the sections are revealed. No automated tests run for this focused UI fix.
- 2026-11-13 — User requested horizontal swipeable protocol cards again. Restored the snap-scrolling protocol row while keeping each card's complete stage list, completion dates and check marks, and pending stages.
- 2026-11-13 — Clarified case detail hierarchy: the case is the chief complaint; its related treatment protocols are secondary. Added a complaint label and protocol context so the relationship is explicit.
- 2026-11-13 — Removed visual progress bars from Case Detail and protocol cards while retaining case and protocol completed/total stage counts; individual stages still show completion dates/check marks or pending status.
- 2026-11-13 — Removed the repeated clinic chip from the Case Detail header; clinic selection remains on the Cases list.
- 2026-11-13 — Refined the Case Detail summary hierarchy: the Chief complaint kicker and complaint title lead, followed by one row with patient name, patient code, and status; stage count and opened/closed dates remain below. Fixed the summary count selectors so the detail renders in the local preview.
- 2026-11-13 — Made protocol cards size to their own stage content instead of stretching to the tallest card in the horizontal row. Placed the patient code under the patient name, with case status alongside the two-line patient identity.
- 2026-11-14 — User narrowed the Cases status filters to In progress and Completed only, with In progress selected by default whenever Cases opens. Removed the All chip and reset the default filter on module open and session clear.
- 2026-11-14 — User approved replacing the horizontal protocol carousel with a vertical, single-open accordion list. Collapsed rows show protocol/tooth and stage count; expanded rows retain the current stage details. Implemented the accordion locally with accessible View/Close controls; no deployment performed.
- 2026-11-14 — Removed a duplicated tooth number from the protocol label and formatted it as `Protocol – Tooth N`. Aligned the stage count directly beside `Stages complete`, separate from the View/Close control.

## Remaining work

- Review the Cases list and detail in the local mobile preview for responsive fit, filter/count behavior, and single-open protocol accordion behavior across cases with completed and pending stages.

- Complete authenticated read-only staging acceptance with a linked doctor account; confirm case scope, detail access, and denial for an unassigned case ID.
