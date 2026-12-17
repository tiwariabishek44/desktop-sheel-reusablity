# Finance and Accounting Phases

**Status:** Phase 1 is implemented under DEN-0033 and local verification has passed; staging PR and rollout are pending. Phase 2 remains planned.
**Applies to:** The clinic's Finance module and its Clinic D1 data.

## Purpose

Grow Finance from its existing day-to-day transaction workflows into a clinic money-management and accounting area in two phases. Phase 1 covers product sales and clinic cash, bank, and wallet accounts. Phase 2 adds the broader accounting system.

## Current foundation in this worktree

The Finance model and Worker currently cover:

- Patient charges, payments, discounts, current patient due, and payment correction history.
- Clinic expenses, staff salary payouts, product and lab purchases, supplier payments, and calculated supplier balances/statements.
- A product catalog and patient product-sale records with item snapshots.
- A calculated Finance overview for recorded money in/out and selected due/spending totals.

The overview remains a calculated report over operational records, not a general ledger. DEN-0033 adds named clinic cash, bank, and wallet accounts, dated opening balances, linked money movements, transfers, and account statements in this local worktree. Historical transactions stay unassigned unless the clinic explicitly maps them. The canonical model is [Finance Data Model](../system/detailed-architecture/07-finance-data-model.md) and [Inventory and Payments Workflow](workflows/inventory-and-payments.md).

Product sales were introduced under [DEN-0015 — Record product sales to patients](../../tickets/verification/DEN-0015-record-product-sales-to-patients.md). DEN-0033 extends that foundation with a sale-time unit dropdown while retaining the selected unit and price on the sale record.

## Phase 1 — Product sales and clinic money accounts

### Patient product sales

- Reuse the product name from the existing product catalog.
- Choose the unit from a dropdown for each sale line. Enter the sale quantity and rate for that chosen unit; calculate and save the line and sale totals.
- Keep the supplier purchase unit on the purchase record. For example, a clinic may buy a carton and record a sale by tube.
- Record the sale as a patient charge. Any money received is a separate receipt and should be attributed to the clinic account that received it.
- Enter patient receipts only through Finance. Work Entry records clinical work and charges; it does not collect receipts. Patient Record can show the billing ledger without a receipt-collection action.
- Do not convert purchase units to sale units, reduce stock, or report stock-on-hand in this phase.

The DEN-0033 implementation uses the supported catalog options for the sale-time dropdown: box, packet, piece, set, bottle, tube, ml, and gram. Purchase units remain separate, with no package conversion or stock deduction.

### Clinic cash, bank, and wallet accounts

- Let each clinic set up the accounts it uses, such as a cash drawer, a bank account, or a digital wallet.
- Record an opening balance and effective date for each account.
- Attribute each actual receipt or payment to the account through which the money moved. Relevant events include patient receipts, product-sale receipts, supplier payments, salary payouts, and clinic expenses.
- Record transfers with linked outgoing and incoming movements, so the transfer changes both account balances without appearing as new income or expense.
- Derive balances and account statements from recorded movements rather than editable balance fields.
- Keep the source transaction, reference, date, and recording user available for audit.

Purchases and other bills remain separate from their payments: recording a supplier invoice establishes an amount owed; paying it records the cash movement from a selected account.

## Phase 2 — Full accounting

Phase 2 adds the accounting layer that classifies and summarizes the clinic's financial events:

- A chart of accounts and a general ledger with balanced debit/credit postings linked to the existing source transactions.
- Reports such as the general ledger, trial balance, profit and loss, balance sheet, and complete cash-flow reports.
- Defined accounting policies for taxes, financial periods, adjustments, and period closing.
- A design for assets and depreciation, loans and other liabilities, and owner equity or withdrawals where required.
- Reconciliation and reporting rules that connect accounting balances with the Phase 1 cash, bank, and wallet activity.

The cash/bank/wallet account list and the chart of accounting accounts are related but serve different purposes. Phase 1 records where cash is held and how it moves; Phase 2 records the accounting classification and balanced effect of each business event.

## Deferred inventory boundary

Inventory quantities, package conversions, stock movements, valuation, and cost of goods sold are deferred for later research. Phase 1 product sales can record a chosen unit, quantity, and price without claiming to know stock remaining or product profit. Any later inventory and accounting design must agree on how purchases, sales, stock changes, and product costs connect.

## Decisions for technical design

- Which account types and account setup fields clinics need, and how opening balances are entered and verified.
- The current sale-unit dropdown reuses the supported catalog options: box, packet, piece, set, bottle, tube, ml, and gram. Clinic-defined units remain a later product decision.
- Whether Phase 1 includes manual statement reconciliation, and whether bank/wallet data import or direct integration is a later separate feature.
- Which clinic roles can create accounts, record movements, transfer money, and reconcile statements.
- The exact chart of accounts, posting rules, tax treatment, financial calendar, and formal statements for Phase 2.
- How existing records and balances are represented when accounting postings begin.
- How later stock valuation and product costs feed accounting reports.

## Scope boundary

This roadmap records the product direction and the Phase 1/Phase 2 boundary. DEN-0033 is the implementation record for Phase 1. Its code and migration remain local to `dental-saas-reconcile`; applying migrations to shared staging, pushing, merging, or deploying requires a separate explicit instruction. Phase 2 needs its own ticket and technical design before implementation.
