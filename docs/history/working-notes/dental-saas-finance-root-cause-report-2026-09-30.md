# Dental SaaS Finance overview root-cause report

**Report date:** 2026-09-30  
**Repository:** `/home/master-x/Desktop/fewa_demo/linux/dental-saas`  
**Branch inspected:** `cloudfare-staging` at `e0ead5e`  
**Scope:** Diagnosis only — frontend, Worker backend, Clinic D1 schema/query paths, canonical architecture, working approach, and test coverage  
**Implementation status:** No fix, migration, deployment, or staging-data change performed

## 1. Executive conclusion

The Finance overview defect is **not caused by lost purchase/payment records and is not primarily a D1 database defect**.

The actual problem is an incomplete Transaction Record read model combined with legacy frontend calculations:

1. Clinic D1 correctly stores the purchase and supplier payment.
2. The supplier repository correctly calculates the resulting balance.
3. The Worker Transaction Record endpoint intentionally returns only cash-movement rows and three cash totals.
4. The Finance overview UI displays twelve metrics, but its page controller supplies data for only the cash rows and three cash totals.
5. The remaining metrics still calculate from optional legacy arrays. Those arrays default to `[]` and are never supplied by `TransactionRecordWorkspace`, so the cards silently render `Rs 0`.

This explains the exact staging evidence:

- Purchases screen: NPR 2,500 — correct.
- Supplier Payments screen: NPR 1,000 — correct.
- Supplier List balance: NPR 1,500 — correct.
- Transaction table supplier-payment row: NPR 1,000 out — correct.
- Total Spend: NPR 14,200 — correct for actual cash movements.
- Purchases, Supplier Payouts, and Current Supplier Outstanding cards: zero — incorrect.

The defect is therefore a **frontend/Worker projection-contract gap**. The authoritative data exists, but the dashboard read model does not deliver all values the UI promises to show.

## 2. Important correction to the browser-test interpretation

The earlier browser report correctly identified inconsistent Finance cards, but one part of its interpretation must be refined after reading the canonical model:

- A purchase invoice is **not itself cash out**.
- It must not appear as a Transaction Record money-out row.
- It must not be added to Total Spend until a supplier payment is actually recorded.
- The separate Purchases card should still report the recorded invoice total for the selected period.

The canonical finance model states:

```text
money in:  patient ledger payment rows

money out: operating_expenses
           salary_payouts
           supplier_payments

not cash movement by itself: purchases
```

Therefore:

- the missing NPR 2,500 transaction row is correct;
- Total Spend of NPR 14,200 is correct: NPR 3,200 expense + NPR 10,000 salary + NPR 1,000 supplier payment;
- the Purchases card showing zero remains wrong;
- the Supplier Payouts card showing zero remains wrong;
- Current Supplier Outstanding showing zero remains wrong.

## 3. Architecture and working-contract findings

### 3.1 Canonical finance ownership

`cloudfare-firebase-saas-architecture/07-finance-data-model.md` defines:

- `purchases` as supplier invoice/debt facts;
- `supplier_payments` as actual cash-out facts;
- current supplier due as opening balance + active purchases − active payments;
- Transaction Record as a calculated report, not a stored table;
- purchases as excluded from cash movement to prevent double-counting.

The D1 model is sufficient for the tested scenario. A new generic transaction table or stored supplier-balance table would contradict the architecture.

### 3.2 Worker authority requirement

The top-level architecture treats the browser as untrusted. The Worker, not the browser, must be authoritative for amounts, balances, and reports.

The Finance integration plan makes this even more explicit:

- “Worker-calculated finance” is non-negotiable.
- The browser must not calculate supplier balances or Transaction Record totals from loaded arrays.
- Transaction Record should render one Worker report response.
- The Worker should derive supplier/lab distinctions.

Current code does not fully satisfy those rules. The cash portion is Worker-calculated, but seven detailed overview metrics remain legacy browser calculations.

### 3.3 Documentation status is ahead of implementation

`finance-backend-ui-integration-plan.md` says the Transaction Record is complete and Worker-backed, while the implementation still contains browser-owned loaded-array totals for detailed cards. The completion claim is therefore too broad.

The testing-system document verifies that supplier payments appear in the Transaction Record, but it does not verify every Finance overview card against source records.

## 4. Frontend trace

### 4.1 Page controller fetches only one limited report

`app/features/finance/TransactionRecordWorkspace.tsx`:

- calls only `clinicApi.transactionRecord(...)`;
- maps returned cash rows into UI transactions;
- stores only `cashInTotal`, `cashOutTotal`, and `netCashAmount`;
- passes `workerTransactions` and this three-value `workerSummary` to the view.

It does **not** load or pass:

- patient account balances;
- purchases;
- supplier payments as typed source facts;
- suppliers/current due values;
- lab-specific purchase/payment/balance projections.

### 4.2 View silently substitutes empty legacy arrays

`app/features/finance/legacy/components/TransactionRecordView.tsx` declares optional props for patients, purchases, supplier payments, and suppliers. It defaults all of them to empty arrays:

```text
patients = []
purchases = []
supplierPayments = []
suppliers = []
```

The view then calculates:

- Patient Outstanding Dues from `patients`;
- Purchases and Lab Purchases from `purchases`;
- Supplier Payouts and Lab Payouts from `supplierPayments`;
- Current Supplier/Lab Outstanding from all three legacy arrays.

Because the workspace never supplies those props, these cards deterministically show zero regardless of the real D1 records.

### 4.3 Why some cards are correct

The following values use the Worker response and are therefore correct:

- Total Revenue;
- Total Spend;
- Net Cash Flow.

General Expenses and Salary Payouts are also correct because the view derives them from the Worker-returned transaction rows.

The affected cards are:

- Patient Outstanding Dues;
- Purchases;
- Supplier Payouts;
- Current Supplier Outstanding;
- Lab Purchases;
- Lab Payouts;
- Current Lab Outstanding.

Supplier Payouts is especially revealing: the NPR 1,000 supplier-payment row is already present in `workerTransactions`, but the card ignores that row and reads the empty `supplierPayments` prop instead.

## 5. Worker/backend trace

### 5.1 Cash query is correct for its current contract

`apps/platform-worker/src/clinic/finance/transaction-record/transactionRecord.repository.ts` unions active:

- patient ledger payments as cash in;
- operating expenses as cash out;
- salary payouts as cash out;
- supplier payments as cash out.

It intentionally does not union purchases. This matches the canonical finance model.

### 5.2 Report response is too narrow for the current UI

`TransactionRecordReport` currently contains only:

```text
transactions
cashInTotal
cashOutTotal
netCashAmount
```

The endpoint has no server-calculated fields for the other Finance overview cards. The frontend therefore cannot render all twelve cards from the report it receives.

### 5.3 Current response also lacks safe supplier/lab classification

Transaction rows identify supplier payments only as `supplier_payment`. They do not expose `payment_scope`, supplier type, or a Worker-derived general/lab classification.

This matters because the schema supports suppliers of type `both`, and migration `0006_lab_payment_scope.sql` added `payment_scope` specifically so a mixed supplier's goods and lab payments are not incorrectly combined.

The current frontend legacy helper classifies an entire supplier as either lab or non-lab. That is not sufficient for a `both` supplier and is another reason the final aggregation belongs in the Worker.

## 6. Clinic D1 and repository trace

### 6.1 Schema is present and appropriate

Migration `0001_clinic_schema.sql` contains the expected canonical tables:

- `suppliers`;
- `purchases`;
- `purchase_lines`;
- `supplier_payments`;
- operating expenses, salary payouts, patient ledger, and patient balance cache.

Migration `0006_lab_payment_scope.sql` adds the general/lab payment distinction required for mixed suppliers.

No missing table or column explains the observed zero cards.

### 6.2 Supplier balance SQL is correct

`apps/platform-worker/src/clinic/finance/suppliers/suppliers.repository.ts` calculates current due as:

```text
opening_balance_amount
+ sum(recorded purchases.total_amount)
- sum(recorded supplier_payments.amount)
```

For the test data:

```text
0 + 2,500 - 1,000 = 1,500
```

That is exactly what the Supplier List displayed. This confirms that the database, purchase write, supplier-payment write, and supplier-balance query are connected correctly.

## 7. Test and history findings

### 7.1 Focused backend tests

The following existing suites were run during diagnosis:

```text
transaction-record service
suppliers service
supplier-payments service
purchases service
```

Result: **4 files passed, 20 tests passed**.

This does not disprove the UI defect. The transaction test checks cash rows and the three cash totals only—the exact limited contract currently implemented.

### 7.2 Missing regression coverage

No frontend test was found for `TransactionRecordWorkspace` or `TransactionRecordView` asserting that overview cards match persisted purchase, payment, and balance data.

The staging API acceptance script checks that a supplier payment appears as a transaction row. It does not assert:

- Purchases card total;
- Supplier Payouts card total;
- supplier outstanding card;
- patient outstanding card;
- lab purchase/payment/outstanding cards.

This allowed backend tests and API acceptance to pass while the visible overview remained wrong.

### 7.3 Defect origin

Git history shows:

- commit `65b3d5d` added the Worker cash report with its narrow contract;
- commit `42bc628` integrated the frontend Transaction Record and introduced the legacy view with optional array props;
- the workspace passed only Worker transaction rows and never supplied the other arrays;
- later work added server cash totals and month filtering but did not close the remaining summary-card contract.

The issue is therefore an integration gap present since the Finance workspace was connected, not corruption introduced by the new staging records.

## 8. Root-cause classification

| Layer | Finding | Classification |
| --- | --- | --- |
| Clinic D1 schema | Required finance tables and lab payment scope exist | Not the root cause |
| D1 data writes | Purchase and payment persist correctly | Working |
| Supplier repository | Current due formula returns the correct NPR 1,500 | Working |
| Transaction repository | Correct cash rows; purchases intentionally excluded | Working for current cash contract |
| Worker report DTO/service | Returns only transactions and three cash totals | Incomplete for the twelve-card UI |
| Frontend workspace | Fetches only the limited Worker report | Primary integration gap |
| Frontend view | Remaining cards calculate from missing optional arrays defaulted to `[]` | Immediate cause of visible zeros |
| Automated tests | Verify cash report but not full visible overview reconciliation | Escape-enabling coverage gap |
| Documentation | Declares browser calculations removed/completion achieved | Documentation drift |

## 9. Recommended implementation boundary for the next phase

No implementation was made in this task. The architecture-aligned direction is:

1. Extend the Worker Transaction Record report to return an explicit server-calculated overview projection alongside the cash rows.
2. Calculate period-sensitive totals in the Worker using the validated `from`/`to` range.
3. Calculate current outstanding balances independently of the selected month.
4. Use `purchase_type` and `supplier_payments.payment_scope`/linked purchase semantics for goods-versus-lab totals, rather than classifying an entire `both` supplier in the browser.
5. Replace the view's legacy array calculations with required typed overview values; do not silently default authoritative financial metrics to zero.
6. Add repository/service tests for every overview field and an integration/component test proving non-zero cards from persisted records.
7. Reconcile the finance integration plan and testing-system claims after the implementation passes.

### Business rule to lock before implementation

The exact treatment of a `both` supplier's opening balance in separate “Supplier Outstanding” and “Lab Outstanding” cards is not fully specified. The database stores one unscoped opening balance, while later payments have a general/lab scope. The team should define whether the cards are mutually exclusive, overlapping, or whether the overview should show one combined supplier liability card.

This decision does not block fixing the tested pure-goods case, but it should be resolved before claiming correct general/lab dashboard totals for all supplier types.

## 10. Final diagnosis

**Actual defect:** the Finance overview is a partially migrated UI. Its cash table and three headline cash totals use the Worker, while seven detailed cards still depend on absent legacy data arrays and therefore display false zeros.

**Not the defect:** purchase persistence, supplier-payment persistence, supplier balance SQL, or the exclusion of purchase invoices from cash spending.

**Severity:** High for financial reporting accuracy; no evidence of underlying finance-record loss.

**Safe next step:** implement the complete Worker-owned overview projection and regression coverage, then repeat the same staging workflow and reconcile every card against the source screens.
