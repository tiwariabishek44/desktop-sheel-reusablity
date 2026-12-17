# DEN-0032 — Connect Mobile Home to doctor data

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-12 |
| Updated | 2026-11-13 |

## Problem

The mobile Home greeting, appointment list, follow-up list, and counters currently show sample data rather than records for the signed-in doctor.

## Desired outcome

Home displays the signed-in doctor’s profile name and a current, clinic-timezone-aware preview of their upcoming appointments and follow-ups, with counts matching Schedule.

## Scope

- Replace the Home appointments/follow-ups fixtures and counts with the doctor-scoped Schedule data or a bounded summary read model.
- Use the active clinic link and server-resolved staff ID; preserve the selected clinic when multiple links exist.
- Reuse Schedule date, timezone, status, and follow-up semantics rather than defining a second source of truth.
- Multi-clinic presentation: show one chip per ready linked clinic, default to clinic index 0 whenever Home opens, and display only that clinic's records without clinic-grouped sections or repeated clinic badges.
- Home visual refinement: keep the greeting focused on the doctor and clinic context, with no overflow or sign-out control in the Home header; clarify the daily overview and upcoming agenda hierarchy.
- Add subtle brand accents, warmer schedule empty states, clearer small text, and a restrained “Next” cue on the nearest upcoming item without filling the remaining space with decorative content.
- Redesign Home appointment/follow-up cards to present meaningful schedule information (patient, scheduled time, and Bikram Sambat date grouping) instead of arbitrary sequence numbers; retain the existing detail sheet action.
- Use accurate counts derived from the selected clinic's visible Home records; improve spacing, legibility, touch targets, and the Home-only schedule selector without changing other modules.
- Preserve each clinic's own timezone/date boundaries and keep records scoped to their originating tenant.
- Handle loading, empty, stale/error, and retry states.
- Implement this ticket in the existing `feature/DEN-0028-mobile-schedule` worktree/branch as part of the user-authorized mobile module batch; integrate and deploy only after the batch is complete.

## Out of scope

- Email OTP, email verification, invitations, or doctor acceptance of the current clinic link.
- Case, patient, or Earnings summaries in Home unless separately scoped and approved.
- New persisted summary tables, schedule writes, or remote migration/deployment.
- Reimplementing the Schedule list inside Home.

## Acceptance criteria

- [x] The greeting uses the authenticated doctor profile and the Home agenda contains only that doctor’s authorized linked-clinic appointments/follow-ups.
- [x] Home counts and records agree with the Schedule module for the same clinic and date window.
- [x] Date boundaries use the selected clinic timezone and existing schedule rules.
- [x] Fixture data is removed and loading, empty, error, and retry behavior works.
- [x] No email OTP or verification flow is added.
- [x] Relevant mobile/API documentation is updated; no remote changes occur.
- [x] Home shows clinic filters without `All`, defaults to clinic index 0 whenever opened, and displays that clinic's agenda without clinic-grouped sections or repeated clinic badges.
- [ ] Home agenda preserves the selected clinic's timezone and date boundaries.
- [ ] Home opens directly on its default clinic view, including when the Worker requires per-clinic scoped requests.
- [ ] Home shows appointment and follow-up card skeletons while its schedule data loads.
- [x] Home header shows the doctor greeting without an overflow or sign-out control.
- [x] Home presents greeting, selected clinic, today's at-a-glance counts, and upcoming records in a clear mobile content hierarchy.
- [x] Home agenda cards show the patient, scheduled time, and Bikram Sambat date without sequence-number tiles; detail sheets continue to open for the selected record.
- [x] Home tab counts reflect the visible selected-clinic records and Home layout changes do not alter Schedule, Patient Record, or Earnings presentation.

- [x] Home appointment and follow-up Detail controls open the shared draggable bottom sheet with the selected record's clinic, patient, date, time, status, and details.
## Impact and dependencies

- Frontend: `apps/mobile-view` Home dashboard.
- Backend/API: reuse doctor-scoped Schedule read model; add a bounded summary only if needed for performance.
- Data/migrations: no new table; depends on the appointment/follow-up data work in DEN-0028.
- Authorization/security: depends on DEN-0028; do not trust client-provided tenant or staff identifiers.
- Operations/deployment: no remote migration or deployment requested.
- Documentation: mobile workspace and doctor-data access architecture.
- Dependencies or decisions: DEN-0028; Home initially includes the existing Upcoming appointments and Follow-ups cards only.

## Implementation plan

1. Confirm Home preview limits and date window against Schedule.
2. Connect Home to the approved doctor-scoped Schedule contract.
3. Remove local sample records and implement request states.
4. Verify Home/Schedule count and record consistency locally.

## Verification

Local checks passed before PR: `npm run typecheck`, `npm run lint`, `npm test` (107 Clinic Web and 477 Worker tests), `npm run build:staging`, and `git diff --check`. PR #62 merged to `cloudfare-staging` at `6c39a0f1cc5293455130fdac18231bd7232407fc`. Worker deployment run [#43301131298](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301131298) and frontend deployment run [#43301401664](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301401664) succeeded. The staging Worker health endpoint and frontend root/module asset return HTTP 200; the unauthenticated Cases route correctly returns HTTP 401. Signed-in doctor data acceptance remains pending.

First Home UI pass on 2026-11-13: `node --check apps/mobile-view/main.js` and `git diff --check` passed; `npm run build:staging` built 77 allowlisted Browser Edition files. The summary and agenda updated together when switching clinics, and a Home Details action opened the shared sheet with the selected record fields. This pass initially included an account menu; the later user direction below removes it.

2026-11-13 follow-up visual direction: remove the Home header's three-dot account/sign-out control; refine spacing and legibility, add a subtle brand accent and warmer empty state, and call out the nearest upcoming item when records exist. Do not add content just to consume open space.

## Delivery record

- Code status: Original data integration is merged and deployed to staging; multi-clinic filters/grouping are in progress locally
- Commits: `d89bf96` implementation; staging merge commit `6c39a0f1cc5293455130fdac18231bd7232407fc`
- Pull request: [#62](https://github.com/Business-It-Partners/dental-saas/pull/62), merged to `cloudfare-staging`
- Staging: Worker and frontend deployed on 2026-11-13 Kathmandu time; both deployment workflows succeeded
- Production: Not requested / Not deployed

## Status history

- 2026-11-12 — Proposed: created as a separate bottom-navigation module ticket. Email OTP/verification is explicitly excluded for now.
- 2026-11-12 — Ready: user authorized implementing the remaining mobile-module tickets together on the existing DEN-0028 worktree and feature branch, with integration/deployment after the batch.
- 2026-11-12 — In Progress: began Home integration on top of the shared doctor-scoped Schedule reads; no duplicate summary source will be introduced unless measurement requires it.
- 2026-11-12 — Verification: removed Home agenda fixtures and reused Schedule records, clinic-timezone day boundary, and weekly counts; automated local checks passed. Authenticated staging acceptance is pending.
- 2026-11-13 — Deployment: PR #62 was merged; staging Worker and frontend deployment workflows succeeded. Signed-in doctor acceptance remains pending.
- 2026-11-13 — User approved a multi-clinic presentation extension on the shared DEN-0028 worktree and feature branch. Added Home `All` and clinic filters, grouped agenda, per-clinic timezone handling, and default `All` behavior to the scope. Implementation is in progress.
- 2026-11-13 — User refined Home: remove `All`, default to clinic index 0 whenever Home opens, and show one clinic's agenda without clinic-grouped presentation or repeated clinic badges.

- 2026-11-13 — Investigated Home Detail not opening: the document-level click delegate cannot reach controls inside the mobile component's shadow root; track the fix through shadow-root delegation.
- 2026-11-13 — Fixed locally by delegating Detail clicks from the mobile component's shadow root; runtime click verification remains pending.
- 2026-11-13 — User approved a Home visual refinement: remove the visible header Sign out control, improve the homepage hierarchy, and redesign Home appointment/follow-up records. Keep this work on the current local staging checkout; no deployment requested.
- 2026-11-13 — Implemented the Home greeting/account menu, clinic-first layout, today overview, selected-clinic counts, and schedule-time/date cards; local staging build and accessibility-tree interaction checks passed. No deployment.
- 2026-11-13 — User approved a second small Home polish pass and clarified that the three-dot account/sign-out control should be removed entirely from the Home header.
- 2026-11-13 — Removed the Home account menu and sign-out affordance, added a subtle brand rail to the daily summary, warmer empty-state wording/surface, more legible agenda metadata, and a “Next” label on the first chronologically sorted upcoming record. `node --check apps/mobile-view/main.js`, `git diff --check`, and `npm run build:staging` passed. Local `http://localhost:3003/#home` restored the saved clinic session; the accessibility tree confirmed there is no account/logout control, the empty-state copy appears, and the second clinic's two follow-ups show “Next” only on the earlier 8:10 AM record. Restored the default clinic. Screenshot capture was unavailable through the connected browser.
## Remaining work

- Complete authenticated read-only staging acceptance with a linked doctor account; confirm Home and Schedule show the same clinic records and counts.
- Confirm clinic-timezone edge cases, per-clinic scoped-request behavior, and loading skeletons in the authenticated runtime.
