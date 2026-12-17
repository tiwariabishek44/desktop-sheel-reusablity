# Inventory and Payments Workflow

## Clinic finance areas

The finance feature contains transaction records, patient payments, operating expenses, salary payments, products, purchases, suppliers, and supplier payments.

Admin has full `finance.manage` access. Reception has the narrower patient-ledger capabilities required to view outstanding amounts and collect patient payments; this does not grant general expense, purchasing, salary, or supplier-payment management.

Patient receipts are collected through Finance. Work Entry records clinical services and patient charges only; it does not collect or post receipts. Patient Record can display the billing ledger, but does not provide a receipt-collection form.

## Financial integrity

- Clinical work and financial ledger entries are related but distinct facts.
- Patient payment collection must record an auditable receipt/ledger event rather than directly rewriting a displayed balance.
- Every actual patient receipt is attributed to the active cash, bank, or wallet account that received it. Work Entry commits contain no payment field.
- A product sold to a patient is one patient-ledger charge with a linked itemized sale record. Any money received remains a separate patient-payment row; the two are not allocated against each other.
- `products.active` controls supplier-purchase selection. `products.sell_to_patients` independently controls whether the product can be sold to patients. Its catalogue price is 0 by default; staff enter the actual positive price when recording each patient sale.
- Product-sale item details snapshot the product name, unit, quantity, sale-time unit price, and line total. Product sales do not change on-hand stock; this system has no stock-movement authority.
- Product-sale correction and void actions are not available in this workflow yet.
- Posted expenses, purchases, supplier payments, and similar facts use correction or void operations rather than destructive edits.
- Supplier statements are calculated from supplier-related facts; do not persist a second manually adjusted balance as authority.
- Commands that can be retried require idempotency protection.
- Mutable master/reference records use row-version checks where supported.

## Inventory boundary

Products and purchases provide the current inventory/procurement foundation. Do not infer a full stock-movement or batch-expiry system unless the schema and feature explicitly implement it.

Detailed model: `docs/system/detailed-architecture/07-finance-data-model.md`.

See [Finance and Accounting Phases](../finance-and-accounting-phases.md) for
the planned product-sales, clinic-account, and full-accounting scope.
