# DEN-0039 — Add a dedicated patient payment collection page

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-15 |
| Updated | 2026-11-15 |

## Problem

Patient Payments currently opens financial details and payment collection in modal dialogs. Staff need one focused patient page that keeps the patient's balance progress, transaction history, product rows, and payment form visible together.

## Desired outcome

The Outstanding patient list has one primary action, **Collect payment**. It opens a dedicated page that follows the supplied mock: patient identity and charges/paid/due summary across the top, transaction history and product sale rows on the left, and the payment collection form on the right.

## Scope

- Replace the patient-list View action with navigation from **Collect payment** to a full page.
- Match the supplied mock's page structure, cards, tables, spacing, and form arrangement. Keep the patient header to name and patient number; adapt fields and values to existing ledger and money-account contracts.
- Show patient context, total charges, total paid, current due, the patient's transaction history, and product sale rows.
- Keep purchase-style product rows with product, quantity, unit, rate, line total, add/delete actions, and a sale total.
- Collect payment with date, method, amount, discount, optional note, and the receiving clinic money account. Use the existing Worker commands and audited ledger records.
- Return to the Patient Payments list through Finance window back navigation; do not add a second in-page back button.
- Preserve existing role and tenant authorization. No database schema change; Cloudflare staging integration and deployment are included in the user's 2026-11-15 authorization.

## Out of scope

- Changes to the separate Product Sold report or the existing DEN-0015 ticket and local worktree.
- New account or ledger models, payment allocation, and unrelated Finance redesign.
- Production deployment or production changes.

## Acceptance criteria

- [x] Outstanding patient rows show **Collect payment** without a **View** action.
- [x] Selecting a patient opens a page, not a modal, with patient identity and charges/paid/due progress.
- [x] The page shows complete patient ledger history with date and the **For** label below it, followed by separate charge, payment, discount, and running balance columns. It opens expanded by default, can be collapsed with **Close** and reopened with **Detail**, and always shows all history without a range filter. Product sale line item names remain in the Product Sales section, not repeated in history.
- [x] The Product Sales section supports itemized sale rows and derives the sale total from the selected products, quantities, units, and rates.
- [x] The separate Product Sold report keeps its sales list and does not show the top-right **Product Sold** create button.
- [x] A payment uses the selected date, method, amount, discount, note, and receiving account, and refreshes the detail page after success.
- [ ] The page matches the supplied two-column mock without unrelated UI/UX changes; the payment form column is slightly narrower, the **Amount received** field starts blank, and patient/card/summary typography stays compact and readable.
- [x] Root typecheck, lint, clinic/Worker test suites (107/490 tests), Finance build, staging-flavor asset build, and `git diff --check` pass. No patient payment or sale test data is written.

## Impact and dependencies

- Frontend: Finance Patient Payments, Finance styles, Finance app navigation/history.
- Backend/API: existing patient ledger/payment and product-sale routes; extend payment note handling only if needed to persist the mock's note input.
- Data/migrations: none expected; `patient_ledger_entries.note` already exists.
- Authorization/security: retain `patient_payments.collect`, `patient_billing_ledger.read`, clinic account validation, and Worker tenant checks.
- Operations/deployment: reviewed PR into `cloudfare-staging`; Worker workflow runs after merge, then manually deploy the staging frontend and verify the hosted UI.
- Documentation: Patient Payments role/workflow contract and this ticket.
- Dependencies or decisions: global Finance window Back returns from the collection page to the patient list.

## Implementation plan

Add a collection detail state to Finance app history, load the authoritative patient ledger and sellable products, and render a dedicated two-column React page. Reuse the existing product-sale and payment Worker commands, adding bounded note persistence through the existing ledger field if required. Update the Patient Payments documentation contract, then run the Finance typecheck/build, staging-flavor build, and whitespace checks.

## Verification

- [x] Root clinic and Worker typechecks pass.
- [x] Finance app typecheck and production asset build pass (Vite reports existing `use client` module directive warnings).
- [x] Staging-flavor assets build successfully on the feature checkout.
- [x] `git diff --check` passes.
- [x] Signed-in local staging requests for the all-time patient ledger and sellable product catalog returned HTTP 200 through the staging proxy.
- [x] PR #96 merged as `387438b`; staging Worker deployment run [#43684858896](https://github.com/Business-It-Partners/dental-saas/actions/runs/43684858896) passed, and `/health` returned `environment: cloudfare-staging`, `status: ok`.
- [x] Staging frontend deployment run [#43684945081](https://github.com/Business-It-Partners/dental-saas/actions/runs/43684945081) passed. The hosted site returned HTTP 200, and the deployed Finance HTML, JavaScript, and CSS SHA-256 hashes matched the local staging build.
- [ ] Signed-in hosted browser review of the collection page and role-specific behavior; no payment or sale write was made during release verification.

## Delivery record

- Code status: Deployed to Cloudflare staging; signed-in acceptance pending
- Commits: `3212ff7`, `a8e10e6`; merged as `387438b`
- Pull request: [#96](https://github.com/Business-It-Partners/dental-saas/pull/96) — merged to `cloudfare-staging`
- Staging: Worker run [#43684858896](https://github.com/Business-It-Partners/dental-saas/actions/runs/43684858896) and frontend run [#43684945081](https://github.com/Business-It-Partners/dental-saas/actions/runs/43684945081) succeeded
- Production: Not deployed

## Status history

- 2026-11-15 — In Progress: implementation approved; issue #95 on the shared tracker. Work is isolated on `feature/DEN-0039-patient-payment-page`, based on `origin/cloudfare-staging` at `c8d16e4`. The user later authorized committing, pushing, merging to Cloudflare staging, and deploying staging; production remains excluded.
- 2026-11-15 — Verification: PR #96 merged as `387438b`; the staging Worker and frontend deployments succeeded. Worker health and hosted Finance asset hashes were verified; signed-in hosted UI acceptance remains.

## Remaining work

- Visually confirm the collection page and affected roles in the signed-in hosted staging app; avoid writing payment or sale data during this review.
