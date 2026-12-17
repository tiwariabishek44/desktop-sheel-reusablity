# Sajilo Dental Clinic Finance Data Model

**Status:** canonical target design
**Scope:** Clinic D1 finance tables for patient billing, clinic spending, products, suppliers, purchases, supplier payments, and staff salary payouts. It does not define patient clinical workflow or change an existing clinic deployment.
**Depends on:** [02 Worker API and Authorisation Architecture](02-worker-api-and-authorisation-architecture.md), [03 Control D1 and Tenant Provisioning](03-control-d1-and-tenant-provisioning.md), [05 Backup, Recovery, and Retention](05-backup-recovery-and-retention.md), and [06 Clinic D1 Foundation Schema](06-clinic-d1-foundation-and-schema.md)

## 1. Finance purpose and decision summary

The finance area answers four practical clinic questions:

```text
What does each patient owe and pay?
What has the clinic spent?
What does the clinic owe each supplier or lab?
What cash came in and went out today, this month, or this year?
```

The locked Clinic D1 finance tables are:

```text
patient_ledger_entries
patient_payment_correction_history
patient_account_balances
patient_product_sales
patient_product_sale_lines
operating_expenses
salary_payouts
clinic_money_accounts
clinic_money_transfers
products
suppliers
purchases
purchase_lines
supplier_payments
```

`Transaction Record` is a calculated report assembled from these facts. It is not another database table; a separate generic transaction table would double-count money.

## 2. Finance rules

- All prices and amounts are `INTEGER` values in whole NPR: `10000` means Rs 10,000. Floating-point money is forbidden.
- A Clinic D1 database belongs to one tenant, so finance tables do not contain `tenant_id` or `clinic_id`.
- Financial facts are auditable and are never physically deleted. Patient payment rows are the current effective state: an authorised correction updates only that payment and appends an immutable before/after snapshot to `patient_payment_correction_history` in the same transaction. A void sets amount and discount to zero and status to `voided`; it is not a cash refund. Clinical charge corrections continue to use linked compensating rows. Product sales are corrected through their own sale endpoint; the correction updates the sale and its matching patient charge, retaining removed line snapshots and an audit before/after record. Sale correction does not read or change a payment.
- `branch_id` is required on financial events where branch attribution matters. Products and suppliers are clinic-wide reference records.
- `clinic_user_id` fields are stable audit references to Control D1 login users. They are not staff-profile or Firebase password fields.
- Patient charges and patient payments are separate ledger events. Supplier purchase invoices and supplier payments are separate facts.
- A lab uses the same `suppliers`, `purchases`, and `supplier_payments` model as a goods vendor; no duplicate lab-finance tables exist.

## 3. Patient Billing Ledger

### 3.1 `patient_ledger_entries`

This is the actual Billing Ledger displayed in the patient record. Every row is one patient finance event.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_ledger_entry_id` | text PK | Yes | Opaque ledger-event identifier. |
| `patient_id` | text FK | Yes | The patient whose balance is affected. |
| `branch_id` | text FK | Yes | Branch where the finance event belongs. |
| `entry_date` | text | Yes | Canonical service/payment date, `YYYY-MM-DD`. |
| `recorded_at` | text | Yes | UTC timestamp for ordering/audit. |
| `entry_type` | text | Yes | `charge` or `payment`. |
| `amount` | numeric | Yes | Positive NPR value; type determines its balance effect. |
| `discount_amount` | integer | No | Whole-NPR discount recorded with a payment; reduces the due without being cash collected. |
| `payment_method` | text | No | Required for payment: `cash`, `eSewa`, `Khalti`, `card`, `bank_transfer`, or `cheque`. |
| `money_account_id` | text FK | No | Clinic account receiving actual money for a payment; null for charges, discounts without cash collected, and historical receipts before account setup. |
| `receipt_number` | text | No | Clinic-readable receipt number for payment evidence. |
| `for_label` | text | No | Immutable, human-readable charge label shown in the Billing Ledger's **For** column, for example `RCT — obturation`. It is normally empty for payments. |
| `note` | text | No | Bounded clinic note. |
| `reverses_entry_id`, `supersedes_entry_id` | text | No | Linked correction/reversal history. |
| `correction_reason` | text | No | Required for a correction. |
| `recorded_by_clinic_user_id` | text | Yes | Login user that recorded the event. |
| `source_case_id`, `source_protocol_id`, `source_stage_id` | text | No | Stable patient-treatment origin IDs for a clinical-work charge and its correction descendants; null for payments and unrelated charges. Added in Clinic migration `0024`. |
| `status` | text | Yes | `recorded`, `corrected`, or `voided`; payment reports use the current effective state. |
| `voided_at`, `voided_by_clinic_user_id`, `void_reason` | text | No | Who voided a payment, when, and why. |
| `row_version` | integer | Yes | Optimistic concurrency version incremented by a payment correction or void. |

Balance effect:

```text
charge                         -> increases patient due by amount
recorded/corrected payment     -> decreases patient due by amount + discount_amount
voided payment                 -> has no balance effect (amount and discount are zero)
```

Only the Worker writes ledger entries. When Today’s Work Done is saved, the Worker creates one `charge` row for each selected patient-specific stage, using that stage’s name as `for_label` and its locked patient price as `amount`; the whole save is idempotent so it cannot create duplicate charges. An authorised payment command creates a `payment`; Admin and Reception access it through the Patient Payments workflow defined by [11 Clinic Role Access Management](11-clinic-role-access-management.md). A payment may have `amount = 0` and a positive `discount_amount` when the clinic waives part or all of a due without collecting cash. Supplier, salary, purchase, and expense records never modify this ledger.

`for_label` is the immutable display snapshot. It keeps the historic Billing Ledger readable even if the clinic later renames a protocol stage.

Clinic migration `0024` adds nullable `source_case_id`, `source_protocol_id`,
and `source_stage_id` columns for clinical-work charges. The Worker sets these
stable links when work is recorded and carries them into new charge corrections
and reversals. This lets an authorised, reason-required DEN-0041 maintenance
command remove a case stage's charge and correction descendants without
matching a label or amount at deletion time. Existing ledger rows are not
backfilled. A completed stage without a linked charge ID, or a protocol/case
containing such a stage, cannot be deleted through DEN-0041. The treatment-plan
read model reports this availability and the Worker enforces it on writes.

### 3.2 `patient_payment_correction_history`

This immutable table records each correction or void of a payment row. It is an audit history, not another payment and does not independently affect balances or cash totals.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_payment_correction_history_id` | text PK | Yes | Opaque correction-history identifier. |
| `patient_ledger_entry_id` | text FK | Yes | Payment row whose current state changed. |
| `action` | text | Yes | `corrected` or `voided`. |
| `old_amount`, `new_amount` | integer | Yes | Payment amount before and after the action. |
| `old_discount_amount`, `new_discount_amount` | integer | Yes | Discount before and after the action. |
| `old_payment_method`, `new_payment_method` | text | Yes | Payment method before and after the action. |
| `old_entry_date`, `new_entry_date` | text | Yes | Payment date before and after the action. |
| `old_status`, `new_status` | text | Yes | Payment status before and after the action. |
| `reason` | text | Yes | Required explanation, up to 500 characters. |
| `changed_by_clinic_user_id` | text | Yes | Login user who made the change. |
| `changed_at` | text | Yes | UTC action timestamp. |
| `request_id` | text | Yes | Request/correlation identifier. |
| `row_version` | integer | Yes | New payment-row version associated with this snapshot. |
| `old_money_account_id`, `new_money_account_id` | text | No | Receiving account before and after this payment correction. |
| `old_note`, `new_note` | text | No | Payment note before and after this payment correction. |

The Worker inserts the snapshot in the same transaction as the payment-row update, cached-balance update, audit event, and idempotency receipt. Database triggers reject updates and deletes to the history table.

Finance Payment Details reads these snapshots through `GET /v1/patient-payments/{paymentLedgerEntryId}/history`, scoped to the requested payment and its active patient. An empty history means no before/after snapshot was saved for that payment; clients must not reconstruct an original amount from other ledger events.

### 3.3 `patient_account_balances`

This is a Worker-maintained speed table, not an independent financial record. It gives reception and due reports a fast current patient balance without summing the full ledger for every patient list row.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_id` | text PK | Yes | One current balance row per patient. |
| `current_due_amount` | integer | Yes | Calculated current patient due in whole NPR. |
| `last_ledger_entry_id` | text | Yes | Last ledger fact included in the calculation. |
| `updated_at` | text | Yes | UTC recalculation timestamp. |
| `row_version` | integer | Yes | Rebuild/concurrency evidence. |

The Worker updates this row in the same transaction as a new ledger fact. Staff never edit it. It can always be rebuilt from `patient_ledger_entries`.

When a stage, assigned protocol, or case is deleted through DEN-0041, the
Worker removes the linked clinical charge rows and correction descendants,
recomputes this balance from the remaining ledger, and preserves patient
payment rows and payment-correction history. Immutable before-state snapshots
and the actor/reason remain in `patient_case_maintenance_history` and
`clinic_audit_events`; those rows are audit evidence, not ledger entries or
cash movements. Standalone appointments and product-sale facts are not part of
the case deletion scope.

### 3.4 `patient_product_sales` and `patient_product_sale_lines`

A patient sale is recorded as one `charge` in `patient_ledger_entries` and one linked sale header. The header's foreign key points to that charge, and a database trigger verifies the patient, branch, charge type, amount, and `Product sale` label match. This keeps the sale visible in the normal ledger and makes its item details available from the Billing Ledger.

| Table / field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_product_sales.patient_product_sale_id` | text PK | Yes | Opaque sale identifier. |
| `patient_product_sales.patient_ledger_entry_id` | text FK, unique | Yes | The single patient-ledger charge for the sale. |
| `patient_product_sales.patient_id`, `branch_id` | text FK | Yes | Patient and attributed branch. |
| `sale_date`, `recorded_at` | text | Yes | Sale date and UTC audit timestamp. |
| `total_amount` | numeric | Yes | Total matching the linked patient-ledger charge. |
| `recorded_by_clinic_user_id` | text | Yes | Login user who recorded the sale. |
| `patient_product_sale_lines.patient_product_sale_line_id` | text PK | Yes | Opaque sale-line identifier. |
| `patient_product_sale_lines.patient_product_sale_id` | text FK | Yes | Parent sale. |
| `product_id` | text FK | No | Catalog product, retained when available. |
| `item_name_snapshot`, `unit_snapshot` | text | Yes | Sale-time product identity for history. |
| `quantity` | real | Yes | Positive amount sold; may be fractional for measured units. |
| `unit_price`, `line_amount` | numeric | Yes | Sale-time unit price and calculated line total. |

The Worker snapshots the catalog name and sale-time unit, validates price and quantity, calculates each line and sale total, and writes the sale header, lines, ledger charge, due projection, audit events, and idempotency receipt in one D1 batch. The Product Sold entry point records sales only; it does not collect payments. Patient Payments records receipts separately, and payments are not allocated to a specific dental charge or product sale. Work Entry records clinical work and charges only.

### 3.5 Independent sale and payment events

Product Sold and Patient Payments are separate entry points and separate Worker commands. A product sale creates a sale record and its patient-ledger charge. A patient payment creates a payment ledger row. Neither record contains a link to the other, and the API does not combine them in a shared billing event.

Correcting or voiding a sale uses the sale ID, validates the sale and its charge versions, and updates the sale, its own charge, the cached patient due, audit evidence, and idempotency receipt in one Clinic D1 batch. The payment rows and payment correction history are untouched. Correcting or voiding a payment uses the payment ledger-entry ID and updates only that receipt, its payment correction history, the cached patient due, audit evidence, and idempotency receipt. Product sale details do not participate in the payment correction.

The Patient Payments report lists payment rows, including voided rows for audit visibility. The Product Sold report lists sale rows. Patient balances are calculated from treatment charges, product-sale charges, payment rows, and their recorded correction states. Money-account statements read effective payment amount, date, and account. Neither report allocates payments to a particular treatment charge or product sale.

## 4. Clinic Spending and Payroll

### 4.1 `operating_expenses`

This records direct clinic spending that is not a supplier purchase invoice and not a staff salary payout.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `operating_expense_id` | text PK | Yes | Opaque direct-expense identifier. |
| `branch_id` | text FK | Yes | Spending branch. |
| `expense_date` | text | Yes | Date money left, `YYYY-MM-DD`. |
| `category` | text | Yes | `rent`, `utilities`, `marketing`, `maintenance`, `equipment`, `taxes_fees`, or `other`. |
| `amount` | integer | Yes | Whole NPR spent. |
| `payee` | text | No | Person or party paid. |
| `payment_method` | text | Yes | Cash or other recorded payment method. |
| `payment_reference` | text | No | Safe bank/receipt/reference number. |
| `note` | text | No | Bounded explanation. |
| `recorded_by_clinic_user_id` | text | Yes | Login user recording the expense. |
| `status` | text | Yes | `recorded` or `voided`. |
| `voided_at`, `voided_by_clinic_user_id`, `void_reason` | text | No | Controlled correction evidence. |
| `created_at` | text | Yes | UTC creation timestamp. |

Do not enter supplier bills, product purchases, lab bills, or salary payouts here. Those have their own tables and would otherwise be counted twice.

### 4.2 `salary_payouts`

This table records every actual staff salary-related payment. It has moved from the foundation schema because it belongs to finance.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `salary_payout_id` | text PK | Yes | Opaque payout identifier. |
| `staff_id` | text FK | Yes | Staff profile being paid. |
| `branch_id` | text FK | No | Branch attribution when applicable. |
| `pay_period` | text | Yes | Payroll period, initially `YYYY-MM`. |
| `payout_type` | text | Yes | `advance`, `salary`, `adjustment`, or `other`. |
| `base_amount` | integer | Yes | Whole-NPR base-salary portion included in this payment; `0` when not applicable. |
| `bonus_amount` | integer | Yes | Whole-NPR bonus portion included in this payment; `0` when none. |
| `amount` | integer | Yes | Whole NPR actually paid: `base_amount + bonus_amount`. |
| `paid_on` | text | Yes | Payment date, `YYYY-MM-DD`. |
| `payment_method` | text | Yes | `cash`, `bank_transfer`, or `other`. |
| `payment_reference` | text | No | Safe receipt/bank reference. |
| `note` | text | No | Bounded internal note. |
| `status` | text | Yes | `recorded` or `voided`. |
| `recorded_by_clinic_user_id` | text | Yes | Login user recording the payout. |
| `voided_at`, `voided_by_clinic_user_id`, `void_reason` | text | No | Controlled correction evidence. |
| `created_at` | text | Yes | UTC creation timestamp. |

There is no unique constraint on `(staff_id, pay_period)`. One staff member may receive an advance, regular salary, and final adjustment in the same month.

The doctor mobile Earnings projection uses only `salary_payouts` rows for the
server-resolved linked doctor `staff_id` with `status = 'recorded'`. It totals
the stored `amount` and can filter by `pay_period`; voided rows are excluded.
This is recorded pay history, not production, commission, patient charges, or
treatment-stage prices. The projection is read-only and adds no compensation
formula or migration.

## 5. Products, Suppliers, and Purchases

### 5.1 `products`

This is the clinic's reference list of things it purchases or may sell to patients. A product is an identity; purchase costs belong on purchase lines and a default patient selling price is optional.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `product_id` | text PK | Yes | Opaque product identifier. |
| `name` | text | Yes | Example: Composite kit, gloves, or dental bur. |
| `category` | text | Yes | `consumable`, `instrument`, `ppe`, `lab_material`, `office`, or `other`. |
| `unit` | text | Yes | `box`, `packet`, `piece`, `set`, `bottle`, `tube`, `ml`, or `gram`. |
| `note` | text | No | Specification or internal note. |
| `active` | integer | Yes | `0` or `1`; inactive products are retained for history but unavailable for new purchases. |
| `sell_to_patients` | integer | Yes | `0` or `1`; independent of purchase activity. When enabled, the catalogue price defaults to 0 and the product is available for patient sale. |
| `default_selling_price` | numeric | No | Zero catalogue default for patient-sale products. Staff enter the actual positive NPR price for each individual sale. |
| `created_at`, `updated_at` | text | Yes | UTC timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id` | text | No | Audit references. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

### 5.2 `suppliers`

This stores every party the clinic buys from, including goods vendors and dental labs.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `supplier_id` | text PK | Yes | Opaque supplier identifier. |
| `name` | text | Yes | Supplier/lab business name. |
| `supplier_type` | text | Yes | `goods`, `lab`, or `both`. |
| `contact_person` | text | No | Primary contact name. |
| `phone`, `email`, `address` | text | No | Supplier contact details. |
| `opening_balance_amount` | integer | Yes | Confirmed amount owed at onboarding; may be negative for supplier credit. |
| `opening_balance_as_of` | text | Yes | Date the opening balance was true, `YYYY-MM-DD`. |
| `active` | integer | Yes | `0` or `1`; inactive suppliers remain visible in history. |
| `created_at`, `updated_at` | text | Yes | UTC timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id` | text | No | Audit references. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

The opening balance is an onboarding fact, not a running balance. Current supplier due is calculated from opening balance, purchases, and supplier payments.

### 5.3 `purchases`

One purchase row is one supplier or lab bill/invoice. It records goods/work received; it does not mean money has been paid.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `purchase_id` | text PK | Yes | Opaque purchase/invoice identifier. |
| `supplier_id` | text FK | Yes | Supplier/lab issuing the bill. |
| `branch_id` | text FK | Yes | Receiving/attributed branch. |
| `purchase_date` | text | Yes | Goods/lab-work received date, `YYYY-MM-DD`. |
| `invoice_number` | text | No | Supplier's document number. |
| `purchase_type` | text | Yes | `product` or `lab_service`. |
| `subtotal_amount` | integer | Yes | Sum of purchase-line amounts before discount. |
| `discount_amount` | integer | Yes | Whole-NPR invoice discount; `0` when none. |
| `total_amount` | integer | Yes | Final amount owed: subtotal minus discount. |
| `note` | text | No | Bounded purchase note. |
| `status` | text | Yes | `recorded` or `voided`; payment status is derived, not stored. |
| `recorded_by_clinic_user_id` | text | Yes | Login user that recorded the bill. |
| `recorded_at` | text | Yes | UTC audit timestamp. |
| `corrects_purchase_id` | text | No | Original bill replaced by this corrected record. |
| `voided_at`, `voided_by_clinic_user_id`, `void_reason` | text | No | Controlled correction evidence. |

Constraint: `invoice_number` must not repeat for the same supplier when present, unless a controlled correction explicitly supersedes the old bill.

### 5.4 `purchase_lines`

This stores the items/work inside one purchase invoice.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `purchase_line_id` | text PK | Yes | Opaque line identifier. |
| `purchase_id` | text FK | Yes | Parent supplier/lab bill. |
| `product_id` | text FK | No | Product reference; nullable for lab-service or non-catalogue lines. |
| `item_name_snapshot` | text | Yes | Invoice-time item/lab-work name preserved for financial history. |
| `quantity` | real | Yes | Positive purchased quantity; this is not money and may be fractional for weight/volume units. |
| `unit` | text | No | Unit snapshot, e.g. box or piece. |
| `rate` | integer | Yes | Whole NPR per unit. |
| `amount` | integer | Yes | Locked line amount: quantity × rate. |
| `note` | text | No | Bounded line detail. |

`purchases.subtotal_amount` must equal the sum of the related line amounts. Product names remain as snapshots so a historical invoice stays readable even if a product is renamed or retired.

### 5.5 `supplier_payments`

This table records money actually paid to a supplier or lab. It is separate from the bill/invoice.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `supplier_payment_id` | text PK | Yes | Opaque payment identifier. |
| `supplier_id` | text FK | Yes | Supplier/lab receiving payment. |
| `branch_id` | text FK | Yes | Paying/attributed branch. |
| `payment_date` | text | Yes | Date money moved, `YYYY-MM-DD`. |
| `amount` | integer | Yes | Whole NPR paid. |
| `payment_method` | text | Yes | `cash`, `eSewa`, `Khalti`, `card`, `bank_transfer`, or `cheque`. |
| `payment_reference` | text | No | Cheque, wallet, or bank reference. |
| `purchase_id` | text FK | No | Optional link when payment was entered with one purchase; generic payments may be unlinked. |
| `note` | text | No | Bounded internal note. |
| `status` | text | Yes | `recorded` or `voided`. |
| `recorded_by_clinic_user_id` | text | Yes | Login user recording payment. |
| `recorded_at` | text | Yes | UTC audit timestamp. |
| `voided_at`, `voided_by_clinic_user_id`, `void_reason` | text | No | Controlled correction evidence. |

Supplier due is calculated:

```text
opening_balance_amount
+ active purchase total_amount values
- active supplier payment amounts
= current supplier due
```

Version one tracks the supplier's overall due. It deliberately has no invoice-by-invoice payment-allocation table. That table is added only if the clinic later needs to show exactly which invoices a consolidated payment settled.

### 5.6 Supplier detail account statement

The Supplier Detail page is a calculated view, not another stored table. Its summary cards use:

```text
Opening balance = suppliers.opening_balance_amount
Total purchased = sum of active purchases.total_amount
Total paid      = sum of active supplier_payments.amount
Balance due     = opening balance + total purchased - total paid
```

Its Account Statement combines the opening balance, active purchase rows, and active payment rows in date order. A purchase is shown in the **Due** column; a payment is shown in the **Paid** column; each row displays the running balance after that event. When events share a date, purchase rows appear before payment rows so the statement reads naturally. The Purchases tab is simply the filtered `purchases` list for that supplier. No supplier-statement or supplier-balance table is stored.

## 6. Relationships and calculated reports

```text
staff_profiles
  -> salary_payouts

suppliers
  -> purchases
       -> purchase_lines
  -> supplier_payments

patients (defined in 09 Patient Care Data Model)
  -> patient_ledger_entries
  -> patient_account_balances (Worker-maintained current-due cache)
  -> patient_product_sales (detail for product-sale charge rows)
```

The Finance Transaction Record is calculated from cash-movement facts:

```text
money in:  patient ledger payment rows

money out: operating_expenses
           salary_payouts
           supplier_payments

not cash movement by itself: purchases
```

A purchase raises supplier due when a bill is received. A supplier payment reduces that due and is the cash-out event. Including both as cash out would double-count the same bill.

The Patient Payments workspace is another read projection over the same
canonical patient ledger and current-balance cache. It combines active payment
rows with outstanding patient balances for reception use; it does not create a
Finance-owned payment table. The selected period for Transaction Record is
validated and applied by the Worker. Browser month controls are presentation
inputs only.

Corrections to operating expenses, salary payouts, supplier payments, and
purchases are atomic Worker commands: the original fact is voided and its
replacement is inserted in the same Clinic D1 batch with audit and idempotency
evidence. A correction is never implemented as two independent browser
requests.

## 7. Explicit exclusions

This version does not include a generic transaction table, a stored supplier-balance table, a standalone lab-finance table, or supplier-payment allocations. It does not let staff directly edit patient due balances, supplier balances, or financial history.

## 8. Phase 1 clinic money accounts

Implementation is tracked in [DEN-0033](../../../tickets/in-progress/DEN-0033-phase-1-finance-sales-and-money-accounts.md). Clinic money accounts represent where money is held; they are separate from the Phase 2 chart of accounts and general ledger.

### 8.1 `clinic_money_accounts`

Each clinic can name a cash, bank, or wallet account and record its opening balance and effective date. The table stores display name and account type only; no bank or wallet credentials are collected. Name, status, and row version are editable. Type and opening-balance facts are fixed after creation. An inactive account remains in history but cannot receive new movements.

### 8.2 Account attribution on financial facts

`patient_ledger_entries`, `operating_expenses`, `salary_payouts`, and `supplier_payments` gain a nullable `money_account_id` foreign key. New actual receipts and payouts created in Finance require an active account whose opening date is on or before the event date. Historical rows stay null and are not assigned automatically. Patient charges and unpaid bills have no account link because no cash has moved. A payment correction retains its receipt's account; a voided source no longer contributes an active movement.

Patient receipts are collected in Finance, including receipts recorded alongside a product sale. Work Entry creates clinical charge facts and never settles them. A product sale remains one patient charge with immutable item snapshots; an actual receipt is a separate ledger payment and is not allocated to a particular treatment or sale line.

### 8.3 `clinic_money_transfers`

One transfer stores source and destination account IDs, amount, effective date, safe reference/note, recording user, status, and void metadata. Both accounts must be active, distinct, and open by the transfer date. A recorded transfer produces one calculated outgoing and one incoming movement; voiding retains the transfer and audit history while removing both legs from current balances. Transfers are not income or expense.

### 8.4 Calculated movements, balances, and statements

There is no independently editable balance column or generic transaction table. The Worker calculates account activity from the opening balance and effective, non-voided patient receipts, clinic expenses, salary payouts, supplier payments, and transfer legs. Each movement retains its source record and recording user. Account balance is opening balance plus inflows minus outflows; statements show movements in effective-date/recorded-time order. Historical sources with a null account ID do not appear in an account statement.

Phase 1 does not add stock movement, unit conversion, cost of goods sold, balanced journal entries, chart of accounts, trial balance, profit and loss, balance sheet, tax treatment, or financial-period close. Those accounting and inventory decisions remain in the later phases described in [Finance and Accounting Phases](../../../product/finance-and-accounting-phases.md).
