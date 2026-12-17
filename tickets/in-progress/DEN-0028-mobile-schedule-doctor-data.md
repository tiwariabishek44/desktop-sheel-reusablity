# DEN-0028 — Connect Mobile Schedule to doctor data

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-12 |
| Updated | 2026-11-13 |

## Problem

The mobile Schedule currently renders sample appointments and follow-ups. Doctor sign-in resolves a doctor profile, but there is no doctor-authorized route to clinic schedule data. Appointment assignment and filtering currently use a doctor's name, while future doctor data access needs the linked clinic staff ID.

## Desired outcome

The signed-in doctor can view only appointments and follow-ups associated with their active clinic staff link, using actual Clinic D1 data. Existing clinic scheduling remains compatible while appointment assignment moves to stable staff IDs.

## Scope

- Add the doctor clinic-data access foundation needed by this module: resolve the authenticated doctor profile, active Control D1 clinic link, tenant database, and linked active doctor `staff_id` on the server. Support selecting among multiple active clinic links without trusting client-supplied tenant or staff IDs.
- Add doctor-scoped read routes for appointment and follow-up lists, date ranges, and schedule counts.
- Add an additive Clinic D1 migration for nullable `appointments.doctor_staff_id` with a staff foreign key and suitable index; backfill only when exactly one doctor staff row matches the stored name. Preserve `doctor_name` as the display snapshot and leave ambiguous legacy rows for review.
- Update appointment API/client contracts to use `doctorStaffId` for new writes and filters. Keep a temporary compatibility path for existing name-only clients that resolves only a unique doctor; do not use names as the mobile authorization key.
- Filter follow-ups using the linked staff ID and existing `requested_by_staff_id`; add a query index if needed. This field means “requested by,” not “assigned to.”
- Replace sample Schedule data with loading, empty, error, and retry states backed by the new routes.
- Keep mobile actions read-only in this ticket.
- Multi-clinic presentation: Home and Schedule show one chip per ready linked clinic, with the first clinic selected whenever either view opens. Each view displays only that clinic's records at a time, with no `All` option, clinic-grouped sections, or repeated clinic badges.
- Full Schedule page renovation: use a visible Schedule heading and short subtitle, clinic chips, the selected-clinic “At a glance” summary, date-range filters, and an easy-to-scan Follow-ups list. Schedule is follow-up-only: omit the “Your schedule” section heading and the Follow-ups/Appointments selector/list from this page. Keep the existing overview, date filters, follow-up record design, Nepali dates, statuses, Details action, and loading/empty/error states otherwise unchanged. Home retains its appointment and follow-up tabs.
- Shared Home/Schedule detail sheet: open at 60% of the mobile viewport height by default, retain drag/tap expansion, and present clinic, patient, date, time, status, and record details in a compact hierarchy without redundant nested cards or excess spacing.
- Each clinic's schedule retains its own timezone and local date boundaries; patient records remain tenant-specific and are never merged across clinics.

## Out of scope

- Email OTP, email verification, invitations, or doctor acceptance of the current clinic link.
- Production migrations, Worker deployment, or frontend publication. Staging release actions are handled separately and require explicit authorization.
- Case, patient, earnings, and Home module integration (tracked separately).
- Matching appointments to patient records by name or phone; the appointment diary has no patient foreign key.
- Follow-up write actions or changing follow-up requester/assignment semantics.

## Acceptance criteria

- [ ] Doctor schedule routes verify the Firebase doctor profile and resolve an active linked clinic staff ID on the server; arbitrary client IDs cannot widen access.
- [ ] A doctor can switch among only their active clinic links; revoked links, inactive staff, inactive tenants, or unready clinic schemas are denied safely.
- [ ] Appointment lists and counts are scoped by `doctor_staff_id`; new appointment assignments and filters use staff IDs while names remain display snapshots.
- [ ] The Clinic D1 migration preserves existing appointment rows and backfills only unique name matches; ambiguous/unmatched rows remain readable and unassigned.
- [ ] Follow-up lists are scoped by `requested_by_staff_id`; no new requester-name column or guessed backfill is introduced.
- [ ] Current clinic and Browser Edition clients continue working through the compatibility period; ambiguous name-only writes fail safely.
- [ ] Mobile Schedule shows real doctor-scoped records, not fixtures, with explicit empty/error/retry behavior.
- [x] At mobile width, app initialization completes without uncaught errors and sign-in/create-account controls respond before authentication is submitted.
- [x] No email OTP or verification flow was added.
- [x] Relevant API and data-model documentation is updated; staging migration and deployment were completed as separately authorized release actions, and production was not changed.
- [ ] Home and Schedule show clinic filters without `All`, default to the first clinic whenever opened, and display only that clinic's records without clinic-grouped sections or redundant record badges.
- [ ] Clinic schedule results preserve that clinic's timezone and date boundaries.
- [ ] If the Worker rejects an aggregate schedule request, Home and Schedule load each ready clinic through its scoped link.
- [ ] Sign out asks for confirmation; cancelling keeps the active doctor session.
- [ ] Home and Schedule show structure-matched skeletons for counts and records while schedule data loads.
- [x] The full Schedule page shows its heading/subtitle, clinic chips, selected-clinic overview, date-range filters, and follow-up records without a “Your schedule” heading or appointment selector/list. Home retains its appointment and follow-up tabs.
- [x] Schedule records use Home's visual language with a readable time tile, Nepali date and natural relative day, explicit textual status, and a purple Details action; empty/loading states are structured and visually consistent.
- [x] Home retains Follow-ups/Appointments tabs; Schedule is follow-up-only, and its date-filter counts match the visible follow-up list for the selected clinic and active filter.
- [x] Home tabs use the inset pill treatment; Schedule keeps its date-range filters and record list aligned to the page content inset.

- [ ] Schedule follow-up Detail controls open the shared bottom sheet with the selected follow-up's clinic, patient, date, time, status, and details; Home's appointment controls remain available.
- [x] The shared Home/Schedule detail sheet opens at 60% of the viewport height and uses compact, readable content without redundant cards or wasted space; it remains scrollable and can expand by dragging or tapping the handle.
## Impact and dependencies

- Frontend: `apps/mobile-view` Schedule and shared session/clinic selection state; existing clinic appointment clients.
- Backend/API: doctor clinic-data resolver, appointment and follow-up read projections, appointment compatibility contract.
- Data/migrations: Clinic D1 migration `0019` for `doctor_staff_id`; follow-up ID already exists.
- Authorization/security: scope every doctor request to the active `doctor_clinic_staff_links` tenant/staff pair; do not turn a doctor profile into a clinic user.
- Operations/deployment: staging migration and deployment were completed as separate explicitly authorized release actions; production remains untouched.
- Documentation: appointment and patient-care data models; doctor-profile access architecture.
- Dependencies or decisions: DEN-0027 profile/link implementation; existing follow-up field is `requested_by_staff_id`. This ticket establishes the shared doctor-clinic resolver for later mobile module tickets.

## Implementation plan

1. Confirm the clinic selection and schedule date-range contract.
2. Add the doctor-scoped clinic resolver and additive migration.
3. Implement ID-based appointment handling and scoped appointment/follow-up reads.
4. Connect the Mobile Schedule UI and update affected existing appointment clients.
5. Verify tenant isolation, legacy rows, compatibility, and local migration behavior; handle staging deployment as a separate explicitly authorized release action.

## Verification

Implementation is deployed to staging. Static checks passed on the feature branch: `npm run typecheck` (clinic web and Worker), `npm run lint` (clinic web), `node --check apps/mobile-view/main.js`, and `git diff --check`. The staging Worker workflow ran `npm run check` and `npm test` successfully, applied and verified Clinic schema version `2026.11.12.19` for both active staging clinic tenants, and deployed the Worker. The Worker health endpoint reports `cloudfare-staging` / `ok`. The staging frontend workflow built and deployed successfully, and the hosted site returns HTTP 200. Authenticated doctor runtime acceptance remains pending: the available staging browser session is a clinic Admin session, so doctor-scoped appointment/follow-up behavior and staff-link isolation have not been verified.

2026-11-13 local Schedule UI refinement: reviewed the signed-in staging-flavor mobile preview at `http://localhost:3003/`. Follow-up rows show a time tile, Bikram Sambat date, natural relative date, textual status, and purple Details action; the zero-appointment state uses the Home-style icon-and-copy surface. Loading rows use the same Schedule card geometry. `node --check apps/mobile-view/main.js`, `git diff --check`, and `npm run build:staging` passed. This UI update remains local and was not deployed.

2026-11-13 full Schedule page renovation: reviewed the signed-in local preview after rearranging the complete page into Home's hierarchy. Confirmed the selected clinic, clinic-local Bikram Sambat date, today/attention overview counts, inset Follow-ups/Appointments tabs, labeled date range, updated record list, Missed filter label/content, and the zero-appointment empty state. Restored the default Follow-ups tab afterward. `node --check apps/mobile-view/main.js` and `git diff --check` passed. No deployment was performed.

## Delivery record

- Code status: Original schedule integration is deployed to staging; multi-clinic behavior and this Schedule UI refinement are in progress locally. No deployment was performed for this UI update.
- Commit: `cc19bcf` — `feat: connect doctor mobile schedule to clinic data`
- Staging sync: `6cd9988` — merge latest `origin/cloudfare-staging` into feature branch
- Branch: `feature/DEN-0028-mobile-schedule`
- Pull requests: [#59](https://github.com/Business-It-Partners/dental-saas/pull/59) implemented the feature; [#60](https://github.com/Business-It-Partners/dental-saas/pull/60) corrected staging release checks. Both merged to `cloudfare-staging`.
- Staging Worker: [workflow run 43255173331](https://github.com/Business-It-Partners/dental-saas/actions/runs/43255173331) succeeded at `40a8319`; Clinic schema `2026.11.12.19` verified for two active tenants; Worker version `e0a8700a-ec90-492c-b7d2-d58d4ab3960b`; health check is `ok`.
- Staging frontend: [workflow run 43255444438](https://github.com/Business-It-Partners/dental-saas/actions/runs/43255444438) succeeded at `40a8319`; [staging site](https://cloudfare-dental-saas-staging.web.app/) returns HTTP 200.
- Authenticated runtime acceptance: Pending a doctor session; the available staging session is an Admin and does not verify doctor-scoped schedule data.
- Production: Not requested / Not deployed

## Status history

- 2026-11-12 — Proposed: created as the first mobile-module ticket; user requested one ticket per bottom-navigation module and one-at-a-time implementation. Email OTP/verification is explicitly excluded for now.
- 2026-11-12 — Ready: user approved implementing DEN-0028.
- 2026-11-12 — In Progress: started implementation in the isolated `feature/DEN-0028-mobile-schedule` worktree.
- 2026-11-12 — Verification: implementation and static checks complete; authenticated runtime acceptance remains pending an authorized rollout that applies Clinic D1 migration `0019` and deploys the Worker.
- 2026-11-12 — Staging sync: merged the two latest `origin/cloudfare-staging` commits into the feature branch as `6cd9988`; static checks passed on the combined result.
- 2026-11-12 — PR opened: #59 targets `cloudfare-staging`; waiting for review and any repository checks before integration.
- 2026-11-12 — PR #59 merged. Staging Worker workflow `43253624004` failed during source verification on a stale Worker schema-version constant and appointment-service test mocks; no migrations or deployment ran.
- 2026-11-12 — PR #60 merged with the schema-version and appointment-service test fixes. Worker workflow `43255173331` passed checks, verified Clinic schema `2026.11.12.19` across two active clinic tenants, and deployed the Worker; health check returned `ok` for staging.
- 2026-11-12 — Frontend workflow `43255444438` built and deployed the staging site successfully; HTTP check returned 200. Doctor-authenticated runtime acceptance remains pending because the available browser session is an Admin.
- 2026-11-13 — Reopened as In Progress after the local staging browser showed inert auth controls. Console reproduced a `dashboardHeader` temporal-dead-zone error at initialization, before control handlers were attached.
- 2026-11-13 — Moved the `dashboardHeader` query before its first use. Reloaded the local staging-flavour app and confirmed the Sign in and Create account tabs respond; no credentials were submitted. Doctor-scoped schedule acceptance remains pending.
- 2026-11-13 — User approved the multi-clinic presentation extension on the same DEN-0028 worktree and feature branch. Added Home/Schedule `All` and clinic filters, all-clinic grouping, per-clinic timezone handling, and default `All` behavior to the scope. Implementation is in progress.
- 2026-11-13 — UI refinement: Home and Schedule must not ask the doctor to choose a clinic to view the default `All` schedule. Sign out must be confirmed before the session is cleared.
- 2026-11-13 — User refined Home/Schedule: remove the `All` clinic filter, select clinic index 0 whenever either view opens, and show one clinic's records at a time without clinic-grouped presentation or repeated clinic badges.
- 2026-11-13 — UI refinement: remove Schedule's four date-summary cards and blue header; display its clinic and appointment/follow-up filters in separate Home-style chip rows.
- 2026-11-13 — User approved replacing the Appointments/Follow-ups filter chips on Home and Schedule with primary underlined tabs; clinic chips and Schedule date filters remain below the tabs.
- 2026-11-13 — User set the Home and Schedule tab order to Follow-ups, then Appointments; Follow-ups is the first and default-selected tab.
- 2026-11-13 — User requested elevating Schedule to the same spacing, hierarchy, and brand visual language as the refined Home page. Keep this polish within DEN-0028 and preserve the existing schedule filters and details flow.

- 2026-11-13 — User requested Home and Schedule tab badge counts to aggregate all linked clinics and remain independent of clinic selection; Schedule badges follow the active date filter.
- 2026-11-13 — Implemented and locally reviewed the Schedule visual refinement: Home-style time tiles and purple actions, Nepali dates with corrected relative-day wording, textual status chips, and a structured empty state. Syntax, diff whitespace, and staging-flavor build checks passed; no deployment was performed. Overall ticket remains In Progress for the outstanding authenticated runtime and multi-clinic acceptance.
- 2026-11-13 — User clarified the expected scope: renovate the whole Schedule page to the same level as Home, rather than limiting the pass to record rows. Updated the approved page hierarchy to include a selected-clinic overview, Home-style inset tabs, and labeled date filters.
- 2026-11-13 — Completed the full local Schedule page renovation and verified the selected-clinic overview, date filter interaction, records, and empty state in the mobile preview. Kept Follow-ups selected when handing back the preview. No deployment was performed; unrelated doctor-data and multi-clinic acceptance remains open.
- 2026-11-13 — User requested the Home and Schedule tab bars run full width edge-to-edge; record lists remain inset.
- 2026-11-13 — Investigated Schedule Detail not opening: the document-level click delegate cannot reach controls inside the mobile component's shadow root; track the fix through shadow-root delegation.
- 2026-11-13 — Fixed locally by delegating Detail clicks from the mobile component's shadow root; runtime click verification remains pending.
- 2026-11-13 — User noticed Schedule's Follow-ups badge showed 5 while the selected clinic displayed 3 records. Keep Home's cross-clinic totals, but scope Schedule tab badges to the selected clinic and active date filter so they match its list. Temporarily hide only Schedule's “At a glance” card for visual review; retain all other content and the card implementation.
- 2026-11-13 — Implemented locally and verified in the mobile preview: Grand Dental's Follow-ups badge shows 3 alongside three rows; selecting Missed changes both the badge and rows to 2; returning to All restores 3. The Schedule “At a glance” card is hidden and the rest of the page remains visible. Syntax and diff-whitespace checks passed; no deployment was performed.
- 2026-11-13 — User approved making Follow-ups/Appointments the Schedule page's first visible controls, removing the visible page title/subtitle for mobile space, and placing clinic and date filters under the tabs. Keep clinic selection shared across tabs; Home's tab presentation remains unchanged.
- 2026-11-13 — User clarified the preferred layout with a reference screenshot: restore the visible Schedule title/subtitle, clinic chips, visible “At a glance” summary, “Your schedule” heading, and inset pill tabs. This supersedes the just-approved social-feed tab layout and temporary summary-card hide; retain the selected-clinic badge fix so the Follow-ups count matches visible records.
- 2026-11-13 — User requested the shared Home/Schedule detail sheet open at 60% of viewport height by default and use a compact content hierarchy without unnecessary cards or spacing; retain all existing sheet content and expansion behavior.
- 2026-11-13 — User approved making Schedule follow-up-only: remove “Your schedule” and the Follow-ups/Appointments selector and appointment list from Schedule, place its date-range filters directly in the flow, and preserve every other Schedule element plus Home's appointment experience.
- 2026-11-13 — Implemented the follow-up-only Schedule locally. Removed the Schedule appointment tab/list and “Your schedule” section, placed the existing date-range card directly after the unchanged clinic overview, and scoped the overview counts and empty/error copy to follow-ups. Checked the Schedule accessibility tree for the heading, clinic selector, overview, date filters, and Follow-ups results; confirmed Home still exposes its Appointments tab. `node --check apps/mobile-view/main.js` and `git diff --check` passed. No deployment was performed.
- 2026-11-13 — Restored the reference layout in the local mobile preview and visually confirmed the Schedule heading/subtitle, clinic chips, visible overview card, inset tabs, date range, and three Follow-up rows; the selected-clinic tab badge remains 3. The staging-flavor local server had stopped, so `npm run dev:staging` was restarted; `localhost:3003` responds again. `node --check apps/mobile-view/main.js` and `git diff --check` passed. No deployment was performed.
- 2026-11-13 — Updated the shared detail sheet locally: default height is 60svh (with a 60vh fallback), patient and clinic identity use a compact inline treatment, date/time/status use unboxed two-column rows, and the details note no longer sits in a decorative card. Reloaded the local app, opened a Schedule follow-up detail, confirmed all record fields remain present, and verified handle tap expands and collapses. `node --check apps/mobile-view/main.js` and `git diff --check` passed. The local preview remains on the detail sheet; no deployment was performed.
- 2026-11-13 — Fixed the Home/Schedule skeleton that persisted after successful doctor-schedule requests. The mapped clinic data exposes `followups` (lowercase `u`), while the new follow-up-only renderer read `followUps`, so rendering failed before it replaced the skeleton. Corrected the field name, reloaded the local preview, and confirmed Schedule renders three follow-ups; All shows 3 records and Missed shows 2. Home still exposes its Appointments tab. `node --check apps/mobile-view/main.js` and `git diff --check` passed. No deployment was performed.
## Remaining work

- Complete authenticated runtime acceptance with a doctor account linked to active clinic Staff; confirm appointments and follow-ups use the linked staff ID and do not expose other doctors' records.
- Complete and review the updated multi-clinic Home/Schedule filter behavior.
- Move the ticket to Done after doctor-scoped runtime acceptance passes.
