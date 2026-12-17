# DEN-0031 — Connect Mobile Earnings to doctor data

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-12 |
| Updated | 2026-11-13 |

## Problem

The mobile Earnings screen displays sample salary slips. It has no Worker connection. Clinic D1 records actual salary-related payouts by `staff_id`, but this is different from clinical production or commission income.

## Desired outcome

The doctor can view their own real earning records from the linked clinic, with amounts and periods that match the confirmed meaning of the Earnings screen.

## Scope

- Earnings means recorded salary payouts from `salary_payouts`, scoped to the active linked doctor staff ID. Exclude voided rows; do not count patient charges or treatment prices.
- Add a doctor-authorized read-only payout history route and replace sample slips with actual records.
- Add a `(staff_id, paid_on)` or equivalent index only if query review shows it is needed.
- Reuse the doctor-clinic resolver from DEN-0028 and handle clinic selection, full payout history, empty states. Do not show a pay-period filter in the mobile Earnings UI.
- Multi-clinic presentation: show a clinic chip filter only (no `All`), default to the first clinic in the server-provided clinic order each time Earnings opens, and keep payouts scoped to that clinic without repeating its name on each salary-slip card.

## Out of scope

- Email OTP, email verification, invitations, or doctor acceptance of the current clinic link.
- Treating patient charges or treatment-stage prices as doctor earnings.
- Payroll writes, salary changes, commission formulas, or remote migration/deployment.
- Other mobile modules.

## Acceptance criteria

- [x] Earnings meaning is confirmed from the existing salary-payout labels and `salary_payouts` source; patient charges and treatment prices are excluded.
- [x] If salary history is selected, only recorded payout rows for the authenticated linked `staff_id` are returned; voided payouts are excluded.
- [x] The Worker does not accept a client-selected staff ID or disclose another staff member’s payout data.
- [x] Sample salary rows are removed; salary history has loading skeletons and an empty state, with no standalone error panel.
- [x] Patient charges are not presented as personal earnings without a separately approved compensation model.
- [x] No email OTP or verification flow is added.
- [x] Finance and doctor-access documentation is updated; no remote changes occur.
- [ ] Earnings shows a clinic-only filter defaulting to the first clinic on each module open; payout records are scoped to that clinic.
- [x] Salary-slip list cards omit the repeated clinic badge while the clinic filter remains available above the list.
- [ ] Earnings shows the available payout history without a user-selectable pay-period filter.
- [ ] Stored Bikram Sambat payment dates render directly as BS dates without passing BS years through the AD-to-BS converter or showing a date-range error.
- [ ] Salary history shows content-shaped skeletons while payout data loads.

## Impact and dependencies

- Frontend: `apps/mobile-view` Earnings history.
- Backend/API: doctor-scoped earning read model.
- Data/migrations: existing `salary_payouts.staff_id`; optional lookup index if justified.
- Authorization/security: depends on DEN-0028; scope payout queries to the server-resolved staff ID.
- Operations/deployment: no remote migration or deployment requested.
- Documentation: finance data model and doctor-profile access architecture.
- Dependencies or decisions: DEN-0028; confirm whether “Earnings” means salary paid or another measure.

## Implementation plan

1. Confirm the business definition for Earnings.
2. Design a minimal read projection from the approved source records.
3. Add the scoped Worker read and connect the mobile UI.
4. Verify amount/status calculations and staff isolation locally.

## Verification

Local checks passed before PR: `npm run typecheck`, `npm run lint`, `npm test` (107 Clinic Web and 477 Worker tests), `npm run build:staging`, and `git diff --check`. PR #62 merged to `cloudfare-staging` at `6c39a0f1cc5293455130fdac18231bd7232407fc`. Worker deployment run [#43301131298](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301131298) and frontend deployment run [#43301401664](https://github.com/Business-It-Partners/dental-saas/actions/runs/43301401664) succeeded. The staging Worker health endpoint and frontend root/module asset return HTTP 200; the unauthenticated Cases route correctly returns HTTP 401. Signed-in doctor data acceptance remains pending.

- 2026-11-13 — Local browser review at `http://localhost:3003/`: salary-slip cards no longer repeat the clinic badge; the clinic filter remains above the list. No business-record write was made; no automated suite was run for this presentation-only change.

## Delivery record

- Code status: Original data integration is merged and deployed to staging; the clinic filter and refined salary-slip cards are in progress locally
- Commits: `d89bf96` implementation; staging merge commit `6c39a0f1cc5293455130fdac18231bd7232407fc`
- Pull request: [#62](https://github.com/Business-It-Partners/dental-saas/pull/62), merged to `cloudfare-staging`
- Staging: Worker and frontend deployed on 2026-11-13 Kathmandu time; both deployment workflows succeeded
- Production: Not requested / Not deployed

## Status history

- 2026-11-12 — Proposed: created as a separate bottom-navigation module ticket. Email OTP/verification is explicitly excluded for now.
- 2026-11-12 — Ready: user authorized implementing the remaining mobile-module tickets together on the existing DEN-0028 worktree and feature branch, with integration/deployment after the batch. Earnings is defined as recorded salary payouts, based on the current UI's payout labels.
- 2026-11-12 — Verification: added staff-scoped recorded-payout summary/history with period filtering and the mobile earnings states; voided payouts and internal payout notes are excluded. Automated local checks passed; authenticated staging acceptance is pending.
- 2026-11-13 — Deployment: PR #62 was merged; staging Worker and frontend deployment workflows succeeded. Signed-in doctor acceptance remains pending.
- 2026-11-13 — User approved a multi-clinic presentation extension on the shared DEN-0028 worktree and feature branch. Added the clinic-only filter, first-clinic default, and clinic-specific totals/labels to the scope. Implementation is in progress.
- 2026-11-13 — UI refinement: remove the pay-period filter; the selected clinic's Earnings view shows the full available payout history.
- 2026-11-13 — Fixed payment-date rendering locally: payout dates stored as Bikram Sambat values are formatted directly as BS, avoiding the AD-to-BS out-of-range error.
- 2026-11-13 — UI refinement: remove the total salary paid out summary card and standalone Earnings error panel; render stored BS pay periods directly instead of converting them as AD dates. Remove the descriptive subtitle below the Earnings heading.
- 2026-11-13 — User requested removing the repeated clinic badge from each salary-slip list card while keeping the clinic filter.

## Remaining work

- Complete authenticated read-only staging acceptance with a linked doctor account; confirm salary slip amounts, BS pay-period labels, and linked-staff isolation.
- Implement the approved clinic filter and clinic labels.
