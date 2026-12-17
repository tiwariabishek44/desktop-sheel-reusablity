# DEN-0040 — Correct patient billing events (payment and product sale)

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-15 |
| Updated | 2026-11-15 |

## Problem

Patient Payments can correct a payment amount, but cannot correct a product sale
recorded during the same reception visit. The sale and payment are distinct
financial facts, but staff need one correction workflow to reopen the whole
visit and keep the patient ledger and account views consistent.

## Desired outcome

From Patient Payments, staff can correct a recorded billing event in the
existing collection-form layout. The form is prefilled with the event's payment
and optional product-sale details. Staff can update payment details and sale
lines, then save one audited correction. Product Sold remains a read-only
report.

## Scope

- Group the optional sale and payment from one collection submission under a
  durable billing-event ID while retaining separate sale-charge and
  money-received ledger records.
- Add event-read and correction Worker operations with tenant authorization,
  idempotency, optimistic concurrency, and validation of the patient, sale,
  payment, products, and receiving account.
- Add a Correct action in Patient Payments that opens the existing collection
  form in correction mode, prefilled from the event. Payment-only, sale-only,
  and sale-plus-payment events must be correctable there.
- Allow editing payment amount and details, and sale items, quantities, rates,
  and totals; allow adding or removing sale lines. Save the existing event
  without creating duplicate sale, payment, line, or receipt records.
- Save sale, payment, patient balance, audit evidence, and command receipt
  atomically. Keep the existing immutable payment-correction history and retain
  sale before/after evidence in the existing audit mechanism; do not add a
  dedicated sale-history table.
- Keep Product Sold read-only. Do not change treatment charges, inventory, or
  payment-allocation rules.
- Update finance/billing documentation and verify the local staging workflow.
- After the user's subsequent staging-release instruction, use a reviewed PR to
  integrate into `cloudfare-staging`, apply the Clinic D1 migration to active
  staging clinics, and deploy the staging Worker and frontend.

## Out of scope

- Editing product sales from the Product Sold report.
- Applying a payment to a particular sale or charge.
- Stock movement, refunds, or inventory accounting.
- Production deployment or migration.

## Acceptance criteria

- [ ] Correct opens a prefilled collection form for a payment-only, sale-only,
  or sale-plus-payment event from Patient Payments.
- [ ] Reception and Admin can use the audited Correct workflow through the
  dedicated payment-correction capability; payment void/delete remains
  restricted to Finance Admin.
- [ ] Correcting payment and/or sale values updates the existing event without
  duplicate ledger, sale, line, or receipt records.
- [ ] Sale charges and payment receipts remain distinct; payment is not
  allocated to the related sale.
- [ ] Corrected patient due and money-account movements agree with the updated
  sale/payment facts.
- [ ] Sale item additions, edits, and removals retain an audit record with
  actor, time, reason, and before/after values; removing a line does not
  silently erase financial history.
- [ ] Stale edits, invalid amounts/accounts/products, retries, and failures
  cannot leave sale, payment, patient balance, or account projections
  inconsistent.
- [ ] Product Sold remains read-only and no inventory/stock movement is
  introduced.
- [ ] Relevant Worker and finance UI type checks, lint/build checks, and the
  isolated migration check pass; finance documentation reflects the behavior.
- [ ] Local staging flavor demonstrates the correction flow.
- [ ] Reviewed changes reach `cloudfare-staging`; the Clinic D1 migration,
  Worker, and frontend staging deployments complete, and staging acceptance is
  recorded.

## Impact and dependencies

- Frontend: Browser Edition Finance Patient Payments and the shared Patient
  Collection form.
- Backend/API: Clinic Worker patient billing route, patient care parser,
  service/repository, and matching API response validation.
- Data/migrations: Clinic D1 event linkage, sale edit/version support, and
  correction audit evidence; existing billing rows need a compatibility path.
- Authorization/security: Worker remains authoritative and tenant-bound; the
  operation must require the appropriate patient-payment/finance capabilities.
- Operations/deployment: Local staging flavor and the explicitly authorized
  Cloudflare staging release. Production is excluded.
- Documentation: Finance data model and payment-correction workflow.
- Dependencies: DEN-0039 collection page and transaction-specific sale-rate
  behavior. The correction form must preserve the entry-time unit price.

## Implementation plan

1. Define a durable billing-event aggregate that links the optional sale charge
   and optional payment without changing their accounting meaning; define how
   historical rows are grouped or treated as standalone events.
2. Add Worker read/correction commands. Validate the complete replacement,
   enforce version checks, calculate the resulting due, and commit the sale,
   payment, balance, audit, and idempotency data as one Clinic D1 operation.
3. Add a correction-mode collection form and event API client. Make the
   Patient Payments Correct action load the full event; leave Product Sold
   read-only.
4. Update the finance data-model and workflow documentation, then verify the
   correction paths and local staging flavor.

## Verification

Implementation checks currently pass:

- `npm run typecheck` — clinic app and Worker.
- `npm run lint` — clinic app.
- `npm run typecheck` and `npm run build` in the Browser Edition Finance package.
- All 22 Clinic migrations apply to an isolated in-memory SQLite database; the Patient Payments report query and correction concurrency-guard SQL prepare against that schema.
- `git diff --check`.

The Finance bundle has been regenerated. PR #103 merged to
`cloudfare-staging`, but its Worker workflow failed in source verification
before any migration or deployment. CI identified three stale expectations:
the new Recorded list for Reception, Reception's correction capabilities, and
the Clinic schema version. These are being aligned in a follow-up PR.
Browser acceptance, Clinic D1 staging migration, Worker deployment, and
frontend deployment remain pending. No automated test suite has been run
locally.

## Delivery record

- Code status: Merged to staging; rollout blocked by pre-deploy CI failure
- Commits: `1359e9e` initial implementation; Reception/Admin permission
  follow-up included on PR #103; CI/schema follow-up `295c986` on PR #104
- Pull request: [#103](https://github.com/Business-It-Partners/dental-saas/pull/103) merged to `cloudfare-staging`; CI follow-up pending
- Follow-up PR: [#104](https://github.com/Business-It-Partners/dental-saas/pull/104) targeting `cloudfare-staging`
- Shared tracker: [Issue #102](https://github.com/Business-It-Partners/dental-saas/issues/102)
- Branch: `feature/DEN-0040-correct-patient-billing-events`
- Staging: Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-11-15 — In Progress: user approved implementation; GitHub issue #102
  created; work isolated on a feature branch based on `origin/cloudfare-staging`
  at `e2c6d6b`.
- 2026-11-15 — Staging delivery authorized by user after implementation;
  production remains excluded.
- 2026-11-15 — Feature branch pushed and PR #103 opened. Local review found the
  correction action needed a dedicated Reception/Admin capability and access
  to the Recorded Patient Payments list. Both are now aligned in the follow-up.
- 2026-11-15 — PR #103 merged as `00b0e90`. The staging Worker workflow stopped
  in source verification before any migration or deployment because three
  existing assertions still expected the pre-feature behavior/schema version.
  A follow-up branch updates those contracts and the Worker schema version.
- 2026-11-15 — Follow-up commit `295c986` pushed and PR #104 opened to update
  the Worker schema version and Reception contract assertions. It is waiting
  for the merge step that re-runs the staging pre-deploy verification.

## Remaining work

- Merge PR #104 and confirm the Worker
  workflow applies migrations and deploys successfully.
- Run the local staging preview
  against the updated Worker after its migration and deployment.
- Deploy the staging frontend after the local preview is acceptable, then
  record end-to-end staging acceptance.
