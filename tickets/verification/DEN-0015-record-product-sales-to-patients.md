# DEN-0015 — Record product sales to patients

| Field | Value |
| --- | --- |
| Status | Verification — sales-list Worker route is deployed to staging; Finance UI refinements remain local; signed-in review pending |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-02 |
| Updated | 2026-11-03 |

## Problem

Clinics can record products purchased from suppliers, but they cannot record products such as toothbrushes or mouth cleaners sold to a patient. The patient ledger therefore cannot show the sale, its amount, or its item details.

## Desired outcome

Staff can mark catalog products as sellable to patients, add one or more products to a patient payment-collection workflow, and review the itemized sale from the patient's billing ledger. The product sale increases the patient's amount due; money received remains a separate, unallocated payment entry.

## Scope

- Extend the existing Product List so a product can be marked “Sell to patients” and given a default selling price. Keep the existing active state for supplier-purchase selection separate from patient sellability.
- In Finance → Patient Payments, allow staff to add multiple sellable products while collecting payment, set each quantity, and adjust each unit price for that sale.
- Add a separate Finance → Product Sold sub-app with a purchase-style sales table and a top-right Product Sold action. Its modal starts with Work Entry-style patient search/selection, then multi-product entry and sale/payment fields.
- Keep the standalone sale modal focused on patient, products, sale/payment date, method, amount, and discount; omit the patient-payment total charges/paid/due summary cards.
- Persist one patient product-sale record linked by foreign key to its patient-ledger charge, with item rows containing product reference where available and snapshots of product name, unit, quantity, unit price, and line amount.
- Record the product-sale total as one patient-ledger charge. Record any money collected as a normal payment row without allocating it between dental treatment and products.
- Show the product sale in Patient Record → Billing Ledger with a Details action that opens its itemized product list.
- Update patient due and Finance projections so product-sale charges affect outstanding balances while only payment rows count as collected cash.
- Add an ordered Clinic D1 migration; coordinate its version with the payment-correction schema work in [DEN-0014](DEN-0014-complete-patient-payment-corrections-on-staging.md).

## Out of scope

- Correcting or voiding a saved patient product sale; discuss and track that separately.
- Allocating a payment between dental charges and product sales.
- Stock-on-hand tracking or stock movements. Current product and supplier-purchase records do not provide an on-hand inventory balance.
- Changing clinic supplier purchases or supplier payments.
- Any production code, database, or data change.

## Acceptance criteria

- [ ] Product List can mark a product sellable to patients and store its default selling price; non-sellable products do not appear in patient sale selection.
- [ ] Staff can add multiple products, quantities, and editable sale-time prices in the patient collection workflow; totals are validated and calculated by the Worker.
- [ ] Admin and Reception users can load the sellable product list and record a product sale with an optional payment from the same collection form. The Finance app grants both routes only with `patient_payments.collect`; the Worker continues to enforce that capability.
- [ ] Product sale rows use row-level add and delete icons like New Purchase, support keyboard-only add/remove and Enter-to-advance through product, quantity, and unit price, and allow up to 50 distinct products.
- [ ] Remove the optional-sale helper sentence; place sale date, payment method, amount paid, and discount together after the product rows in one responsive row.
- [ ] Finance → Product Sold appears for Admin and Reception. Its purchase-style table lists the Bikram Sambat sale date, patient, sold products, and total; the top-right action opens patient search followed by multi-product sale entry and the four payment fields in one responsive row.
- [ ] The Product Sold list reads item snapshots from the Worker-owned clinic database through a route gated by `patient_payments.collect`; patient lookup uses the existing patient directory capability.
- [ ] A saved sale creates a patient-ledger charge and linked itemized sale details. The stored sale-time product name, unit, quantity, and price remain stable if the catalog later changes.
- [ ] A payment is stored separately and is not assigned to dental or product charges. Patient due reflects charges and sales minus payments.
- [ ] Patient Billing Ledger shows a Product Sale entry with a Details view listing its products, quantities, and prices.
- [x] Patient Billing Ledger labels for the sale and its item details are in English, and ledger dates use the Bikram Sambat calendar with Latin digits.
- [ ] Supplier Purchases continue to represent clinic purchases from suppliers and are unaffected.
- [ ] Clinic D1 migration and local/staging verification evidence are recorded; no stock movement or product-sale correction/void behavior is implied.

## Impact and dependencies

- Frontend: Finance Product List, Finance Patient Payments, and Patient Record Billing Ledger.
- Backend/API: product sellability and price validation, patient sale commands, linked ledger-charge creation, payment collection, patient billing reads, and Finance projections.
- Data/migrations: sellability and default-price fields on products; patient product-sale header and item rows linked to a patient-ledger charge; ordered Clinic D1 migration coordinated with DEN-0014.
- Authorization/security: existing clinic tenant isolation and payment/finance capabilities must be enforced by the Worker.
- Operations/deployment: local verification first; staging release and Clinic D1 migration use the documented staging process.
- Documentation: finance data model, patient-care data model, and patient billing workflow.
- Dependencies or decisions: this is a patient product sale, distinct from the existing supplier purchase workflow. Payment correction and void behavior is tracked separately.

## Implementation plan

Extend the product catalog, add a Worker-owned product-sale command and linked sale-item storage, integrate product selection with patient payment collection, expose a permission-scoped product-sales report for the standalone Finance sub-app, declare the Finance app's product and sale route grants for `patient_payments.collect`, and add the patient directory lookup grant. Expose item details from the patient ledger and align both sale forms' multi-line controls and keyboard flow with New Purchase. Keep supplier-purchase records and payment allocation unchanged. Verify calculation, persistence, tenant authorization, idempotency, and patient/Finance projections before staging release.

## Verification

- [x] Finance app broker grants product-list GET and product-sale POST only with `patient_payments.collect`; static review confirms Admin and Reception receive this capability from the Worker role policy. `git diff --check` passed.
- [x] Sale form has purchase-style add/delete icon controls, stable rows capped at the Worker limit of 50, Enter-to-advance keyboard handling, no optional-sale helper sentence, and date/method/amount/discount fields after the product rows. Finance TypeScript check and bundle build passed.
- [x] Added a Product Sold Finance sub-app for the same `patient_payments.collect` capability, patient search using the patient directory, purchase-style month/search table, and a standalone product-sale modal without summary cards.
- [x] Added a tenant-bound Worker sales-list endpoint that reads grouped item snapshots and patient details from Clinic D1, protected by `patient_payments.collect`; the Finance app grants this endpoint and the patient lookup route.
- [x] Finance and Worker TypeScript checks passed; Finance browser bundle and local staging-flavor assets rebuilt. `git diff --check` passed.
- [ ] Patient product-sale rows visually match the New Purchase add/delete icon pattern, and keyboard navigation can add, remove, and move through multiple items.
- [x] Worker TypeScript check: `npm run check --workspace @dentmitra/platform-worker`.
- [x] Deployed the sales-list Worker route to Cloudflare staging in workflow [41591419340](https://github.com/Business-It-Partners/dental-saas/actions/runs/41591419340), commit `118c014`; workflow typecheck and all 458 Worker tests passed. Control D1 had no pending migrations and both active clinic schemas were already at `2026.11.02.18`.
- [x] Post-deployment route check changed from HTTP 404 `not_found` to HTTP 401 `clinic_auth_required` without credentials, confirming the endpoint is registered and remains authenticated. No patient sale or payment was written.
- [x] Finance app typecheck and build: `npm run typecheck` and `npm run build` in `apps/clinic-web/browser-edition/apps/finance`.
- [x] Browser app bundle build generated Finance 1.7.18 and Patient Record 1.0.4 assets.
- [x] Staging flavor frontend build: `npm run build:staging`; it targets Firebase project `dental-managemetn-staging`.
- [x] Read-only Control D1 check confirmed the only active staging clinics are `stg-grand-132f259bb026` and `stg-sagun-1a827a9281d2`; both are at Clinic schema 2026.11.02.17 before this migration.
- [x] Fresh backup of the two retained active staging clinics completed by [workflow run 41444924107](https://github.com/Business-It-Partners/dental-saas/actions/runs/41444924107).
- [x] Deploy Worker through [Cloudflare staging GitHub Action run 41446321326](https://github.com/Business-It-Partners/dental-saas/actions/runs/41446321326); Clinic D1 migration 0018 applied before Worker deployment.
- [x] Restart local staging-flavor app on port 3003; root and Finance/Patient Record bundles returned HTTP 200.
- [ ] Sign in to the local staging app and visually review the sale workflow without recording a test sale.

Additional staging evidence:

- The read-only Control D1 query listed only Grand and Sagun as active staging clinics.
- Both retained Clinic D1s report schema version `2026.11.02.18` after deployment.
- The staging Worker `/health` returned HTTP 200 with `environment: cloudfare-staging`; deployed Worker version `c914a874-947c-41bd-8380-cba7bbb5f4ae`.
- The successful Worker action ran 458 tests across 51 files. Worker TypeScript check passed.
- The staging Browser Edition build targets Firebase project `dental-managemetn-staging`; app server reports the staging API endpoint. No Firebase Hosting workflow ran.
- Staging Worker version `9fe210ff-69a1-4684-8cab-e834c9d719f4` includes the Product Sold report route; `/health` returns `environment: cloudfare-staging`, status `ok`.
- No patient sale or payment data was written during verification; production was not changed.
- The standalone Patient Record M17 `tsc --noEmit` check remains unsuccessful because its package setup reports unresolved CSS module declarations, package export typings, and a missing Vite plugin. The centralized Browser Edition bundle build completed successfully.

## Delivery record

- Code status: Product-sale backend, migration, and sales-list route are staging-deployed; Finance permission and UI refinements are local only; visual review pending
- Commits: `e052058` (`feat(finance): record patient product sales`), `34efa73` (`fix(staging): align worker release contracts`), `118c014` (`feat(finance): add patient product sales report route`)
- Pull request: Directly released to the authorized `cloudfare-staging` branch
- Staging: Worker version `9fe210ff-69a1-4684-8cab-e834c9d719f4`; Clinic D1 schema 18 on Grand and Sagun
- Production: Not requested / Not deployed

## Status history

- 2026-11-02 — Proposed: ticket created for patient product-sale recording and itemized billing details.
- 2026-11-02 — Ready: user approved implementation of the defined scope.
- 2026-11-02 — In Progress: implementation started on the Cloudflare staging branch.
- 2026-11-02 — Verification: fresh backups completed for the two retained clinics; migration 0018 and Worker deployed successfully; local staging-flavor UI is serving the updated bundles on port 3003. Signed-in visual review remains.
- 2026-11-03 — Verification: signed-in review surfaced missing Finance app grants for loading sellable products and submitting product sales. Added both routes under `patient_payments.collect`; source review confirms Admin and Reception role grants; signed-in browser review remains.
- 2026-11-03 — In Progress: user requested purchase-style plus/delete controls, keyboard-friendly multi-line sales, removal of the optional helper sentence, and one payment-details row following the product lines.
- 2026-11-03 — Verification: implemented the requested form layout and keyboard flow, rebuilt Finance locally, and passed its TypeScript check; visual keyboard review remains.
- 2026-11-03 — In Progress: added the standalone Product Sold module, patient lookup, and clinic sales-list read route on the existing local checkout; no staging deployment or sale write was performed.
- 2026-11-03 — Verification: deployed the Worker sales-list route to Cloudflare staging in workflow 41591419340; all 458 Worker tests passed, active clinic schemas were already current, and an unauthenticated route check returned the expected clinic-auth-required response. Finance UI updates remain local; no sale was written.

## Remaining work

- Sign in to the local staging UI and visually verify Admin and Reception can search for patients, load products, and use keyboard add/remove/Enter flow in both sale forms; do not write a test sale.
- Track stock movements and sale correction/void behavior separately if requested.
