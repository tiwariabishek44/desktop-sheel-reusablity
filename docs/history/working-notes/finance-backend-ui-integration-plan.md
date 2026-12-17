# Sajilo Dental Finance Backend and UI Integration Plan

**Status:** implemented, deployed, and accepted through authenticated staging
API persistence checks; final logged-in visual review remains
**Scope:** the remaining Sajilo Dental Finance modules in the Cloudflare SaaS, from
the existing migrated UI through authenticated Cloudflare Worker APIs and
tenant-local Clinic D1 persistence.
**Last updated:** 2026-09-30

## 1. Authority and purpose

This document is the execution source of truth for the Finance implementation
sequence, UI-to-backend mapping, and acceptance gates.

It does **not** replace the canonical finance domain design. The following
documents remain authoritative for business rules, table semantics, tenant
security, and platform operation:

- [`07-finance-data-model.md`](../../system/detailed-architecture/07-finance-data-model.md)
- [`01-cloudflare-saas-system-architecture.md`](../../system/detailed-architecture/01-cloudflare-saas-system-architecture.md)
- [`02-worker-api-and-authorisation-architecture.md`](../../system/detailed-architecture/02-worker-api-and-authorisation-architecture.md)
- [`06-clinic-d1-foundation-and-schema.md`](../../system/detailed-architecture/06-clinic-d1-foundation-and-schema.md)
- [`dental-saas-working-approach.md`](dental-saas-working-approach.md)

If this plan conflicts with a canonical architecture document, the canonical
document wins and this plan must be corrected before implementation continues.

## 2. Current position

### 2026-09-28 completion snapshot

All Finance modules now use authenticated Worker/Clinic-D1 reads rather than
session-only demo data: Product List, Supplier List, General Expenses,
Purchases, Supplier Payments and statement, Salary Payments, Patient Payments,
and Transaction Record. Patient Payments intentionally reuses the canonical
Patient Care ledger and balance cache. Transaction Record remains a calculated
cash report and applies the selected period in the Worker. General-expense,
salary-payout, supplier-payment, and purchase corrections are atomic audited
replacement commands.

The Worker and intentional frontend staging release are complete. Authenticated
staging acceptance verifies persisted product/supplier reads, atomic purchase,
expense, salary, and supplier-payment corrections, patient payment replay,
ledger adjustments, Treatment Progress, Patient Payments, and server-filtered
Transaction Record. The only remaining gate is the logged-in visual review.

The existing Finance UI remains an isolated legacy-style presentation layer,
but every active Finance workspace now receives its persistent data through a
Worker-backed provider. The demo store remains only as compatibility plumbing
for legacy hooks and is not the active source for these screens.

### 2026-09-30 Transaction Record overview correction

The Transaction Record response now includes one Worker-calculated `overview`
projection for every summary card: current patient due, period expenses,
purchases, supplier/lab payouts, salary payouts, and current supplier/lab
outstanding. The browser only renders those values; it no longer falls back to
legacy empty arrays for the non-cash cards. Purchases remain invoice volume and
supplier due, not cash-out, so only a supplier payment contributes to Total
Spend.

### Completed: Product List

Product List is the first completed persistent Finance slice.

- Clinic D1 table: `products`.
- Worker endpoints: `GET`, `POST`, and `PATCH /v1/clinic/products`.
- Product writes use the resolved tenant Clinic D1, idempotency receipts,
  tenant-local audit events, and optimistic `row_version` checks.
- The existing Product List UI and modal remain visually unchanged. The browser
  translates legacy presentation category labels to canonical D1 enum values.
- Worker code was deployed to `cloudfare-staging` on commit `fce03fa`.
- The Finance frontend remains local only; it is not published to Firebase
  Hosting until the complete Finance section is reviewed.

### Completed: Supplier List

- Clinic D1 table: `suppliers`.
- Worker endpoints: `GET`, `POST`, and `PATCH /v1/clinic/suppliers`.
- Supplier writes use tenant-local audit/receipt records and optimistic
  `row_version`; the list's due amount is calculated by the Worker from the
  opening balance, recorded purchases, and recorded supplier payments.
- The existing list/form UI is connected locally. It adds the required
  supplier-type selection while holding the legacy Supplier Detail statement
  until its two source modules are persistent.
- Worker code was deployed to `cloudfare-staging` on commit `3f9e446`.

### Completed: General Expenses

- Clinic D1 table: `operating_expenses`.
- Worker endpoints: `GET`, `POST /v1/clinic/operating-expenses`, and
  `POST /v1/clinic/operating-expenses/:id/void`.
- Direct expense commands derive the active default branch, use whole NPR,
  enforce constrained categories/payment methods, and create tenant-local
  audit/idempotency evidence. Final records are voided with a reason rather
  than updated in place.
- The existing local UI now sends the new optional payment reference and uses
  one atomic correction command to void and replace the corrected fact. Supplier bills,
  lab bills, and salary payouts are deliberately not offered as categories.
- Worker code was deployed to `cloudfare-staging` on commit `21f4894`.

### Completed: Purchases

- Clinic D1 tables: `purchases` and `purchase_lines`.
- Worker endpoints: `GET`, `POST /v1/clinic/purchases`, plus controlled
  `POST /v1/clinic/purchases/:id/void` and `:id/correct` operations.
- The Worker validates active supplier/product references, matches supplier
  role to purchase type, derives all line/subtotal/discount/total values,
  and writes the invoice header, lines, audit event, and idempotency receipt
  as one Clinic D1 batch.
- A purchase is now only an invoice/debt fact. The local migrated UI keeps its
  invoice layout but no longer offers payment method, paid amount, or due
  controls; Supplier Payments will record cash movement separately.
- Worker code was deployed to `cloudfare-staging` on commit `827add4`.

## 3. Non-negotiable implementation rules

1. **Worker-only data path.** The browser never accesses D1, R2, Firestore, or
   a tenant selector directly. It sends an authenticated request to the
   central Worker, which resolves the tenant and authorises the command.
2. **One tenant per Clinic D1.** Clinic finance tables carry no `tenant_id` or
   `clinic_id`; isolation is supplied by the Worker-selected Clinic D1 binding.
3. **Money uses whole NPR integers.** `5000` means Rs 5,000. Floating-point
   money is forbidden.
4. **Idempotency and audit.** Every material write supplies an
   `Idempotency-Key`; the Worker writes the response receipt and redacted
   tenant-local audit event with the business write.
5. **No silent edits of financial facts.** Expenses, salary payouts, purchase
   invoices, supplier payments, patient charges, and patient payments are
   corrected through an authorised void/reversal/replacement with a reason.
   Only reference records such as products and suppliers use normal mutable
   optimistic-concurrency updates.
6. **Worker-calculated finance.** The browser must not calculate patient due,
   supplier balance, account statements, or the Transaction Record from its
   loaded arrays. Those are Worker projections from canonical facts.
7. **Branch attribution.** Financial-event tables require `branch_id` where
   the canonical schema says so. While each clinic operates one branch, the
   Worker may derive the verified default branch without changing the modal.
   A compact Branch selector is added to those existing forms before a
   multi-branch clinic can record finance events.
8. **Payment methods are constrained.** The Worker accepts only the canonical
   allowed values. Legacy free-text payment controls must become constrained
   selections while preserving their visual style.
9. **Forward-only database change.** Never edit a released Clinic D1 migration.
   A real schema gap requires a new ordered migration and controlled tenant
   schema upgrade before the Worker relies on it.
10. **Frontend release discipline.** Local staging-flavour UI review follows a
    successful bounded Worker deployment. Firebase Hosting publication happens
    only after the entire Finance section is complete and reviewed.

## 4. Finance dependency order

```text
Products                         COMPLETE
  -> Suppliers                    COMPLETE
      -> General Expenses          COMPLETE
      -> Purchases + purchase lines     COMPLETE
          -> Supplier Payments + Supplier Statement
              -> Salary Payouts

Patient-care completed-stage workflow
  -> Patient billing ledger and Patient Payments
      -> Transaction Record
```

General Expenses has no database dependency on Suppliers, but it is delivered
after Suppliers so the finance reference-data pattern is established first.
Patient Payments must not start until the Patient Care Worker can finalise a
completed stage and create its related `charge` ledger row atomically.

## 5. Module execution contracts

### 5.1 Suppliers — completed slice

**Clinic D1 table:** `suppliers`
**Existing UI:** Supplier List, Supplier Form modal, Supplier Detail account
statement, and the existing active/inactive controls.

**Keep visually unchanged:**

- Supplier name, contact person, phone, email, address, opening balance, and
  opening-balance-as-of inputs.
- Active/inactive list tabs and toggle.
- List table shape: party name, contact number, contact person, address,
  balance, status, actions.
- Supplier Detail summary cards and account-statement layout.

**Required UI/data adjustments:**

- Add one `Supplier type` selection: `goods`, `lab`, or `both`. The former
  `isLab` boolean cannot represent a supplier that serves both roles.
- Map the existing Lab supplier chip to `supplier_type = lab` or `both`.
- Keep email out of the list table; it remains in the edit/detail form.
- Replace browser-calculated balance/statement values with Worker-returned
  summary and statement projections once purchases/payments exist.
- Hold the visual account statement now; it may initially show only opening
  balance until purchase/payment slices are complete.

**Worker work:**

- List, create, read/update/retire Supplier records.
- Whole-NPR signed `opening_balance_amount`; negative supplier credit is valid.
- Validate canonical date, email when supplied, text bounds, supplier type,
  active status, idempotency, audit, and row version.
- Later extend the same feature with Supplier Detail calculated statement routes.

**Acceptance:** create/edit/retire persists after refresh and a retry cannot
create a duplicate supplier.

### 5.2 General Expenses — completed slice

**Clinic D1 table:** `operating_expenses`
**Existing UI:** General Expenses view, record modal, filters, rows, and void
interaction.

**Keep visually unchanged:**

- Date, category, amount, payee, payment method, note, filters, table, and
  general record-expense flow.

**Required UI/data adjustments:**

- Add optional `Payment reference` input for a receipt, wallet, cheque, or
  bank reference.
- Use a constrained payment-method control instead of arbitrary free text.
- Add status visibility/filtering when voided records need to be reviewed;
  ordinary lists show recorded records by default.
- Replace ordinary Edit with a controlled correction action: void the original
  with a reason, then optionally open a prefilled new record form. Do not
  update a final expense in place.
- Branch is initially resolved to the default branch; add a Branch control only
  when multi-branch finance recording is enabled.

**Worker work:**

- List/filter, record, and void direct clinic expenses.
- Exclude supplier invoices, lab bills, and salary payouts: those belong to
  their separate tables and must not be double-counted here.
- Validate category, whole NPR amount, canonical date, payment method,
  reference/note lengths, branch, void reason, idempotency, and audit evidence.

**Acceptance:** a recorded expense appears after refresh; a void removes it
from normal cash reporting while preserving auditable history.

### 5.3 Purchases

**Clinic D1 tables:** `purchases`, `purchase_lines`; references `suppliers`,
`products`, and `branches`.
**Existing UI:** Purchases list, purchase form, line-item editor, purchase
detail, correction, and void flow.

**Keep visually unchanged:**

- Supplier picker, invoice date, invoice number, product/lab line editor,
  quantity, unit, rate, calculated line amount, subtotal, discount, total,
  note, list, detail, and history layout.

**Required UI/data adjustments:**

- Retain or add visible `Purchase type`: `product` or `lab service`.
- Product lines send the selected product ID when one exists, but always send
  item-name and unit snapshots for permanent readable invoice history.
- The Worker recalculates line amount, subtotal, discount, and total. Browser
  calculations are display guidance only.
- Remove the current `Paid now` and payment-method area from the purchase form.
  A purchase is a supplier bill, not proof that cash left the clinic.
- When an immediate payment is wanted, save the purchase first, then open the
  existing Supplier Payment form prefilled with the supplier/invoice. These
  remain two financial facts.
- “Correct purchase” must create a controlled replacement/linked record and
  void or supersede the original with a reason; it is not a normal update.

**Worker work:**

- Atomic create of purchase header, lines, audit event, and idempotency receipt
  in one Clinic D1 operation.
- Require active Supplier; active Product only for new catalog-backed lines.
- Enforce positive quantity, non-negative whole-NPR rate/amount, exact totals,
  canonical date, valid type, and per-supplier recorded invoice uniqueness.
- List/read purchase details and void/correction operations.

**Acceptance:** no partial invoice can persist; retry does not duplicate an
invoice; the purchase increases supplier due but does not appear as a cash-out
Transaction Record row.

### 5.4 Supplier Payments and Supplier Statement

**Clinic D1 table:** `supplier_payments`; calculated from `suppliers`,
`purchases`, and `supplier_payments`.
**Existing UI:** Supplier Payments list/modal and Supplier Detail statement.

**Keep visually unchanged:**

- Supplier, date, amount, method, reference, note, payment list, void flow,
  and Supplier Detail statement layout.

**Required UI/data adjustments:**

- Add optional `Related purchase invoice` selector. It is a link only, not a
  version-one invoice-allocation system.
- Restrict method choices to canonical payment methods.
- Replace direct payment overwrite with void/replacement behaviour and a
  required reason.
- Render supplier total purchased, total paid, due, and running statement from
  a Worker projection rather than from browser-loaded purchase/payment arrays.

**Worker work:**

- List/filter, record, read, and void supplier payments.
- Validate that an optional linked purchase belongs to the selected supplier.
- Calculate statement in date order: opening balance, purchases in Due,
  payments in Paid; purchases sort before payments on the same date.
- Calculate supplier due as opening balance plus active purchases minus active
  supplier payments. Do not create a stored supplier-balance table.

**Acceptance:** a payment persists after refresh, reduces supplier due, appears
once as cash-out in Transaction Record, and a void reverses its reporting and
statement effect without deleting history.

### 5.5 Salary Payouts

**Clinic D1 table:** `salary_payouts`; references `staff_profiles` and
optionally `branches`.
**Existing UI:** Salary Payments view and record modal.

**Keep visually unchanged:**

- Staff member picker, paid date, base amount, total, payment method, note,
  salary table, and void workflow.

**Required UI/data adjustments:**

- Rename visible `Allowance` to canonical `Bonus`.
- Add `Payout type`: `advance`, `salary`, `adjustment`, or `other`.
- Add optional `Payment reference`.
- Use real `staff_profiles` from the Staff Worker API instead of demo staff.
- Keep the total display, but the Worker verifies `amount = base_amount +
  bonus_amount`.
- Replace ordinary edits with void/replacement handling.

**Worker work:**

- List/filter, record, and void payouts.
- Validate active staff, canonical pay period (`YYYY-MM`), whole-NPR component
  amounts, payment method, reference/note bounds, branch, void reason,
  idempotency, and audit evidence.
- Permit multiple payouts for one staff member in one period; no one-payout-per-
  month constraint exists.

**Acceptance:** payout persists after refresh, appears once as cash-out in
Transaction Record, and a void preserves history while removing its active
cash effect.

### 5.6 Patient Payments and Billing Ledger

**Clinic D1 tables:** `patient_ledger_entries`, `patient_account_balances`; the
charge side also depends on Patient Care completed-stage finalisation.
**Existing UI:** Patient Payments outstanding-patient list and payment history.

**Dependency gate:** do not implement this module before Patient Care can
atomically save a completed patient treatment stage and its matching `charge`
ledger entry.

**Keep visually unchanged:**

- Outstanding-patient list, patient payment history, and patient context. The
  actor and UI location for payment collection follow the canonical Clinic Role
  Access Management policy.

**Required UI/data adjustments:**

- Add optional `Discount / waiver amount` and `Receipt number` to the payment
  form.
- Render current due from Worker-maintained `patient_account_balances`.
- Render billing/payment history from the Worker ledger projection, not static
  patient fields or browser totals.
- Payment correction is a linked financial-ledger correction with a reason;
  never normal edit/delete.

**Worker work:**

- Patient Care creates a charge in the same transaction as completed work.
- An authorised actor creates a separate payment ledger event, with amount,
  optional discount, method, receipt number, and note. Admin and Reception
  presentation and access follow the canonical Clinic Role Access Management
  policy.
- Update `patient_account_balances` in the same transaction as each new ledger
  fact. This is a rebuildable speed cache, never a manually edited record.

**Acceptance:** completed clinical work cannot create duplicate charges on
retry; partial payment and discount update due correctly; reception cannot
fabricate clinical stage completion.

### 5.7 Transaction Record

**Persistence:** no Transaction Record table exists or will be added. It is a
Worker-calculated report.

**Keep visually unchanged:**

- Period filter, summary cards, date/type/description/method/amount table, and
  cash-in/cash-out visual treatment.

**Required UI/data adjustments:**

- Remove browser `buildCashTransactions(...)` calculations and loaded-array
  totals.
- Render one Worker report response, including date filtering, cash rows, and
  every Financial overview card value.
- Continue to visually distinguish supplier and lab payments when useful; the
  Worker derives that from supplier type.

**Worker report sources:**

```text
cash in   = active patient ledger payment rows
cash out  = active operating expenses
            active salary payouts
            active supplier payments

excluded  = purchases (they create supplier due, not cash movement)
```

**Acceptance:** every active money movement appears once, voided facts are
excluded from normal reporting, purchases do not double-count as cash-out, and
the browser does not own the calculation. A purchase and a later supplier
payment must show distinct purchase, supplier-payout, and current-outstanding
values after a refresh.

## 6. Standard module delivery sequence

Every remaining module follows this order:

1. Confirm the canonical table/relationship and this plan's UI mapping.
2. Add a forward-only Clinic D1 migration only when a genuine schema gap is
   found; run controlled tenant schema upgrade before using it.
3. Build feature-oriented Worker types, repository, service, controller, and
   route registration.
4. Add focused Worker tests for validation, tenant actor use, idempotency,
   concurrency or correction rules, and important financial invariants.
5. Replace only that screen's local demo adapter with `clinicApi` calls. Keep
   the migrated visual component and interaction layout.
6. Run local Worker tests/typecheck and frontend typecheck/lint/staging build.
7. Commit and push the bounded Worker change to `cloudfare-staging`; use the
   protected GitHub Actions workflow for Worker deployment.
8. Run the frontend locally using `npm run dev:staging` against the deployed
   Worker and verify create/read/correction plus browser refresh persistence.
9. Record the module as complete here. Do not publish the Finance frontend
   until the full Finance section is approved.

## 7. Completion gates for every module

A module is complete only when all of the following are true:

- [x] Its UI uses no local demo adapter for that module's persistent data.
- [x] Its Worker routes resolve the tenant from the verified clinic actor.
- [x] The browser cannot choose a tenant, D1 binding, role, branch authority,
      balance, or final financial amount.
- [x] Create/read/update-or-void behaviour matches the canonical data model.
- [x] Material finance writes are idempotent and auditable.
- [x] Page refresh reads the Worker/D1 persisted result.
- [x] Worker typecheck and focused/full tests pass locally.
- [x] Frontend typecheck, lint, and staging production build pass locally.
- [x] The bounded Worker change is deployed successfully to Cloudflare staging.
- [ ] Local staging-flavour manual review passes.

## 8. Explicit exclusions

- No generic `transactions` table.
- No stored supplier-balance or supplier-statement table.
- No standalone lab-finance tables.
- No browser Firestore or direct D1/R2 access.
- No frontend Firebase Hosting publication before the complete Finance section
  is reviewed and intentionally released.
