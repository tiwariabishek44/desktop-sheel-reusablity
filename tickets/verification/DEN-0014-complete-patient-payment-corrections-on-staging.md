# DEN-0014 — Complete patient payment corrections on Cloudflare staging

| Field | Value |
| --- | --- |
| Status | Verification — deployed to staging; authenticated visual review pending |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-02 |
| Updated | 2026-11-16 |

## Problem

The agreed patient payment correction flow has a local draft, but the current Cloudflare staging Worker and Clinic D1 databases still use the old payment-adjustment behavior. Staff cannot yet rely on the corrected amount and status as the current payment truth in staging.

## Desired outcome

In staging, staff can correct or void a patient payment simply, see the current effective amount and status in Finance and the patient ledger, and retain an immutable record of every correction.

## Scope

- Reconcile the existing local draft tracked by [DEN-0013](../verification/DEN-0013-auditable-patient-payment-corrections.md) with the latest `cloudfare-staging` branch, preserving unrelated work.
- On Payment Details, show a clear recorded/corrected/voided status and the selected payment’s before-and-after amount from its own immutable correction history. If no history was captured, state that the original amount is unavailable; never infer it from unrelated ledger events.
- Provide Finance and patient-ledger actions to correct a payment amount or void it, with a reason and clear recorded/corrected/voided status. Keep all patient-ledger interface labels in English, and display ledger dates and payment-date selection in the Bikram Sambat calendar with Latin digits, matching Finance.
- Update payment-specific Worker behavior so correction updates the existing payment row and void sets its effective amount to zero and status to `voided`; preserve the current compensating-entry behavior for charge corrections.
- Keep the payment-row update, immutable history entry, patient-balance update, audit event, and idempotency receipt consistent as one operation. Make patient balances and Finance reports use the effective payment state and exclude voided payments.
- Add Clinic D1 migration 17 for payment status and void metadata plus an immutable correction-history table. Apply it to all active Cloudflare staging Clinic D1 databases before the Worker depends on it; no separate D1 database is needed.
- Verify the local staging-flavour flow and the released staging flow, recording the actual evidence here.

## Out of scope

- Cleaning, deleting, or otherwise changing the previously discussed Rs 1,500 payment rows; handle that separately.
- Changing charge-correction semantics or implementing cash refunds.
- Any production code, database, or data change.

## Acceptance criteria

- [x] Correcting a payment updates its effective amount and marks it `corrected`; voiding sets its amount and discount to zero and marks it `voided` without physically deleting the row.
- [x] Each correction or void preserves before/after amounts and statuses, reason, actor, timestamp, request ID, and row version in immutable history.
- [x] Patient balances, collection totals, and Finance cash-in reflect the current effective payment state; voided and already-reversed payments are not counted twice.
- [x] Authorized staff can correct or void payments in Finance and review the current state in the patient ledger; interface labels are English and dates use the Bikram Sambat calendar with Latin digits.
- [x] The versioned Clinic D1 migration is verified on every active staging Clinic D1 before the Worker release uses the new schema.
- [x] Local and staging verification evidence, including limitations, is recorded. The Rs 1,500 cleanup remains untouched.
- [ ] Payment Details shows the selected payment’s correction or void status and the latest exact before/after values from its own history; missing legacy history is reported without guessing.

## Impact and dependencies

- Frontend: Finance Patient Payments and patient Billing Ledger.
- Backend/API: patient ledger correction/reversal commands, balance/report projections, audit, and idempotency handling.
- Data/migrations: Clinic D1 schema `2026.11.02.17`; the staging release workflow upgrades every active staging clinic before Worker deployment.
- Authorization/security: existing `finance.manage`, tenant isolation, row-version conflict checks, and command idempotency remain enforced.
- Operations/deployment: reconcile with the current staging branch; stage the schema before Worker code relies on it; release frontend and Worker through their respective staging paths.
- Documentation: finance and patient-care data models and the payment correction decision.
- Dependencies or decisions: [DEN-0013](../verification/DEN-0013-auditable-patient-payment-corrections.md) records the local-only draft and its boundaries.

## Implementation plan

Review the existing draft against the latest staging branch, finish and locally verify the UI/Worker changes, then roll out the additive Clinic D1 migration and staging code through the documented staging release paths. Check effective totals and correction history using non-destructive staging verification. Keep the patient-ledger interface in English and use Finance's Bikram Sambat date presentation with Latin digits. Do not modify the deferred Rs 1,500 records.

## Verification

Previous local and staging verification for the payment-correction workflow is recorded above. The latest history-details change was verified as follows:

- Worker and Finance TypeScript checks, lint, Finance Browser Edition build, root staging build, and `git diff --check` passed.
- The Finance Browser Edition built successfully (version 1.7.18). No tests were run manually.
- Pull request [#106](https://github.com/Business-It-Partners/dental-saas/pull/106) was squash-merged as `04fe12681d6e9edc97a476587854d46773d8cf4b`.
- Worker release workflow [#43799841333](https://github.com/Business-It-Partners/dental-saas/actions/runs/43799841333) passed, including its automated checks and staging deployment. No database migration was required for this read-only history endpoint.
- The staging Worker `/health` endpoint returned `status: ok` and `environment: cloudfare-staging`.
- Frontend hosting workflow [#43800243074](https://github.com/Business-It-Partners/dental-saas/actions/runs/43800243074) passed. The staging app returned HTTP 200 and its served Finance bundle contains the payment status, history summary, and unavailable-legacy-history messages.
- The user screenshot showed the history request failing. Investigation found the Browser Edition host API allowlist did not include the new read-only history route, so the request was rejected before reaching the Worker.
- PR [#108](https://github.com/Business-It-Partners/dental-saas/pull/108) added `GET /v1/patient-payments/{uuid}/history` to Finance's host grant with `patient_billing_ledger.read`; `npm run build:staging` and `git diff --check` passed.
- Frontend hosting workflow [#43801956126](https://github.com/Business-It-Partners/dental-saas/actions/runs/43801956126) passed. The live app's `/apps/catalog.js` now includes the new grant, and Worker `/health` remains `ok` in `cloudfare-staging`.
- Signed-in visual confirmation after this latest frontend release remains pending. No patient payment rows were changed.

## Delivery record

- Code status: Implemented and deployed to staging; signed-in visual review pending
- Commits: `04fe12681d6e9edc97a476587854d46773d8cf4b` (history API/UI), `564a54521ebb21b2b3e1ad301ee76b8a9da45405` (host route grant)
- Pull requests: [#106](https://github.com/Business-It-Partners/dental-saas/pull/106), [#108](https://github.com/Business-It-Partners/dental-saas/pull/108)
- Staging: Worker workflow [#43799841333](https://github.com/Business-It-Partners/dental-saas/actions/runs/43799841333); Finance frontend workflows [#43800243074](https://github.com/Business-It-Partners/dental-saas/actions/runs/43800243074), [#43801956126](https://github.com/Business-It-Partners/dental-saas/actions/runs/43801956126)
- Production: Not requested / Not deployed

## Status history

- 2026-11-02 — Proposed: ticket created to track completion and staging delivery of the agreed patient payment correction workflow.
- 2026-11-02 — In Progress: reconciled the local draft with latest staging source and implemented Worker, migration, Finance, patient-ledger, and documentation changes.
- 2026-11-02 — Verification: local typechecks, test suites, package builds, and migration-chain verification passed. Staging rollout is awaiting the authorized staging workflow.
- 2026-11-02 — Verification: re-enabled the manually disabled staging Worker workflow, deployed commit `85893a4`, verified all 10 active staging Clinic D1 schemas and Worker health, and started the local staging-flavour UI. Authenticated UI review remains.
- 2026-11-03 — In Progress: updated the patient-ledger presentation requirement to English labels with Finance-style Bikram Sambat dates and Latin digits after review found the ledger had been translated too broadly.
- 2026-11-03 — Verification: traced the local launch error to an initial bundle build resolving repository Vite 5.4.21 and producing a 1,205,942-byte script above the launcher's 1,048,576-byte limit. Rebuilt with pinned Vite 8.3.4; the 528,426-byte bundle and manifest hashes now match. No frontend hosting deployment was run; authenticated visual review remains pending.
- 2026-11-16 — Verification: merged PR #106 and deployed the Worker and Finance frontend to Cloudflare staging. Authenticated before/after data review remains pending; legacy payments without stored correction history explicitly report the original amount as unavailable.
- 2026-11-16 — Verification: diagnosed the failed details history request as missing Finance host API grant (the Worker route was present). Merged PR #108, deployed the staging frontend, and confirmed the live catalog includes the route. Signed-in visual confirmation remains.

## Remaining work

- Open Finance again (hard-refresh or reopen it if already open) and confirm a payment with saved history shows its before/after values; a legacy payment without history should show “original amount unavailable.” No record mutation is needed for this review.
