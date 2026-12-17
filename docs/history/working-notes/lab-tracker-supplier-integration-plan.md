# Sajilo Dental Lab Tracker and Lab Supplier Integration Plan

**Status:** implemented; Worker deployed to `cloudfare-staging` and the active clinic schema upgraded on 2026-09-27. Authenticated browser acceptance remains a final operator check.
**Scope:** Lab Supplier Records, Lab Supplier Detail, Lab Tracker, and Lab
Order Detail/Edit in the Cloudflare/Firebase Dental SaaS.
**Last updated:** 2026-09-27

## 1. Purpose and authority

This is the execution plan for making the migrated staging Lab UI functional
through the authenticated Cloudflare Worker and the resolved clinic's D1
database.

It does not replace the canonical architecture or Finance design. If there is a
conflict, these documents win:

- [`dental-saas-working-approach.md`](dental-saas-working-approach.md)
- [`patient-care-frontend-worker-integration-plan.md`](patient-care-frontend-worker-integration-plan.md)
- [`finance-backend-ui-integration-plan.md`](finance-backend-ui-integration-plan.md)
- [`06-clinic-d1-foundation-and-schema.md`](../../system/detailed-architecture/06-clinic-d1-foundation-and-schema.md)
- [`07-finance-data-model.md`](../../system/detailed-architecture/07-finance-data-model.md)

The browser remains a presentation client only:

```text
Browser UI
  -> Firebase ID token
  -> Cloudflare Worker (tenant resolution, authorisation, validation, audit)
  -> selected Clinic D1
```

The browser must never select a tenant/database, read Firestore, write D1
directly, or claim that a clinical or financial fact was stored without a
successful Worker response.

## 2. Product outcome

The Lab menu has two connected areas:

1. **Lab supplier records** — the directory and financial relationship with a
   dental laboratory.
2. **Lab Tracker** — clinical jobs sent to a laboratory, tracked from sent to
   received to fitted.

The desired end-to-end result is:

```text
Create/select active lab supplier
  -> create a lab order for an existing patient case
  -> send / receive / fit the work
  -> record the lab invoice in Finance
  -> record payment to the lab
  -> see the same orders, bills, payments, and due balance in Lab Supplier Detail
```

There is one supplier record, one lab-order record, and one financial ledger.
The Lab UI must not copy those records into a second local store.

## 3. UI migration rule

The staging branch UI is the visual and interaction reference.

- Preserve the current layouts, tables, filters, tabs, detail drawer, forms,
  labels, buttons, status timeline, and visual language as closely as possible.
- Reuse the application's shared modal, primary-action, table-action, snackbar,
  and detail back-button components.
- Retain the current Lab Supplier List, Lab Supplier Detail, Lab Tracker, Lab
  Order Drawer, and Edit Lab Order modal presentation.
- Remove only controls that cannot be supported by the canonical backend, or
  add a compact control only when a required Worker field has no existing UI
  home.
- Do not redesign the Lab screens while wiring them.

## 4. Canonical ownership and current data model

| Concern | Canonical owner | Clinic D1 data |
| --- | --- | --- |
| Lab directory/contact data | Shared Finance Supplier | `suppliers` where `supplier_type` is `lab` or `both` |
| Clinical lab job | Lab feature | `lab_orders` |
| Lab invoice/debt | Finance Purchase | `purchases` with `purchase_type = lab_service` and `purchase_lines` |
| Cash paid to lab | Finance Supplier Payment | `supplier_payments` with `payment_scope = lab` |
| Lab balance and statement | Worker read projection | opening balance + recorded lab invoices - recorded lab payments |

`lab_orders` already holds the required clinical references and lifecycle:

- patient and chief complaint/case IDs;
- selected supplier ID and immutable `lab_name_snapshot`;
- procedure/work, tooth scope, shade, notes;
- requested, sent, received, and fitted dates;
- status: `sent`, `received`, `fitted`, or `cancelled`;
- optimistic `row_version`.

The supplier snapshot intentionally remains on a historical order if the
supplier is renamed later. It is not a duplicated supplier master record.

## 5. No duplicate Lab Supplier backend

The Lab Supplier Records page is a filtered view of the shared Finance Supplier
module, not a new supplier table or repository.

An eligible lab is an **active** supplier whose type is `lab` or `both`.

- A `lab` supplier is available to lab orders and lab-service purchases only.
- A `both` supplier can also provide ordinary goods.
- A `goods` supplier never appears as a selectable lab for a clinical order.
- Deactivation prevents new lab orders but does not remove historical orders,
  invoices, payments, statements, or the name snapshot.

## 6. Screen-by-screen contracts

### 6.1 Lab Supplier Records

**Keep from the migrated UI**

- Search field, active/inactive tabs, supplier table, totals, pagination.
- Add Lab Supplier, Detail, Edit, Deactivate/Reactivate actions.
- Name, location, contact person, and phone.

**Worker data**

- Read `GET /v1/clinic/suppliers?scope=lab`; the Worker filters `lab` and
  `both` records.
- Add through `POST /v1/clinic/suppliers` with `supplierType: lab` or `both`.
- Edit/deactivate through the existing Supplier update command using
  `rowVersion` conflict handling.
- Do not render purchases, payments, due, or statement data in Lab Tracker.

**Acceptance**

Creating, editing, or deactivating a lab supplier persists after refresh and
the active Lab order form offers only eligible active labs.

### 6.2 Lab Supplier Detail

This is the per-laboratory operational detail page. Finance Supplier Detail is
the sole surface for supplier balances, purchases, payments, corrections, and
account statements.

**Keep from the migrated UI**

- Shared **Back to Lab Supplier Records** action in the standard detail-page
  position.
- Supplier name and contact summary.
- One **Lab Orders Sent** table.

**Lab Orders Sent**

- Read the existing `lab_orders` filtered by supplier.
- Show patient, associated case, work, tooth/shade, sent date, and current
  status.
- Selecting an order opens the same Lab Order Detail view as Lab Tracker.

No financial summary cards, opening balance, statement, payment action, or
month filter appears in Lab Tracker. Lab Supplier Detail reads only Lab Order
data and never requests or calculates financial data.

### 6.3 Lab Tracker

**Keep from the migrated UI**

- All Orders, Sent, Received, and Fitted filters.
- Month filter, table columns, badges, status check controls, actions,
  pagination, and removed/cancelled area where the UI already exposes it.

**Worker data**

- Read `GET /v1/lab-orders` with supported status, supplier, patient/case, and
  date filters.
- Create `POST /v1/lab-orders`.
- Edit or transition `PATCH /v1/lab-orders/:labOrderId` using `rowVersion`.
- Read patient-specific records through
  `GET /v1/patients/:patientId/lab-orders` when shown inside Patient Record.

**Behaviour**

- `sent -> received -> fitted` is a forward clinical journey.
- Cancellation is retained as an auditable `cancelled` order; it is not a hard
  delete and cannot be silently restored.
- A status control only changes the order after the Worker confirms it.
- Errors, conflicts, unavailable state, and refresh state are visible to the
  user; no displayed action is a silent no-op.

### 6.4 Create Lab Order

Lab must be independently usable before the later Work Entry integration.

- Add a `New Lab Order` action to Lab Tracker using the shared centered modal.
- Search/select an existing patient and then one of that patient's valid cases
  (chief complaints).
- Select an active `lab` or `both` supplier.
- Enter procedure/work, tooth scope, shade, requested/sent date, and optional
  instructions.
- On save, create one real `lab_orders` row, show a success snackbar, and
  refresh Lab Tracker and the selected Lab Supplier Detail page.

The Worker validates that the patient exists in the resolved clinic, that the
case belongs to that patient, and that the supplier is an active eligible lab.

### 6.5 Lab Order Detail and Edit

**Keep from the migrated UI**

- Right-side order detail drawer with patient/case context, selected lab, sent
  date, status journey timeline, notes, close action, and Edit Order action.
- Centered Edit Lab Order modal with supplier, work/procedure, tooth, shade,
  notes, and save controls.

**Required adaptations**

- Populate only from Worker DTOs, never legacy browser-session lab arrays.
- Use active eligible suppliers in the edit picker. Existing historical orders
  still render their snapshot even if their supplier is now inactive.
- Require the current `rowVersion` when saving. On a conflict, preserve form
  data, show a clear refresh message, and do not overwrite another user's
  change.

## 7. Worker and database implementation rules

### 7.1 Existing routes and commands

The Worker already has the basic Lab Order route group:

```text
GET   /v1/lab-orders
GET   /v1/patients/:patientId/lab-orders
POST  /v1/lab-orders
PATCH /v1/lab-orders/:labOrderId
```

The Finance Supplier and Supplier Payment routes remain the sole financial
source:

```text
GET/POST        /v1/clinic/suppliers
PATCH           /v1/clinic/suppliers/:supplierId
GET             /v1/clinic/suppliers/:supplierId/statement
GET/POST         /v1/clinic/supplier-payments
POST             /v1/clinic/supplier-payments/:supplierPaymentId/void
```

Lab Supplier Detail reads only the existing Lab Order route. It does not need a
Supplier Detail/Statement projection, new financial endpoint, or database
change.

### 7.2 Database decision

The existing clinic schema already contains `suppliers`, `purchases`,
`purchase_lines`, `supplier_payments`, and `lab_orders`. Therefore this phase
does **not** create a second Lab Supplier table, Lab Balance table, Lab Invoice
table, or browser-owned Lab cache.

This implementation adds forward-only migration `0006_lab_payment_scope.sql`.
It marks a payment entered from the Lab UI as `lab`, so a `both` supplier's
ordinary goods payment cannot reduce the Lab Supplier balance. Historical
payments linked to a lab-service invoice, and payments for lab-only suppliers,
are migrated to that scope; ambiguous historical payments for `both` suppliers
remain general rather than being guessed into the clinical Lab ledger.

Before implementation, confirm the target Clinic D1 schema has those released
migrations. If a genuine read-performance or missing-field gap is discovered:

1. add a new forward-only numbered clinic migration;
2. update the tenant schema-upgrade path;
3. apply it through the existing clinic upgrade process before deploying code
   that depends on it;
4. never edit an already released migration or mutate another tenant directly.

No Super Admin feature/UI work is required for normal Lab operations. The
existing tenant provisioning and clinic schema-upgrade mechanism remains
responsible for making the released schema available to each clinic.

### 7.3 Financial and clinical boundaries

- A lab order is clinical coordination. It does not create a purchase, charge,
  supplier payment, patient payment, or patient balance change.
- A lab invoice is a Finance `lab_service` purchase and increases the supplier
  due.
- A supplier payment is a Finance fact. Only a lab-scoped payment (or a legacy
  payment linked to a lab-service invoice) reduces the Lab Supplier due.
- Patient stage completion and patient charges remain Work Entry work and are
  outside this Lab delivery slice.

## 8. Frontend structure and integration order

Keep the active application shell thin. Lab UI components remain feature
scoped, while API adapters and DTO conversions stay separate from presentation.

```text
app/features/lab/
  LabSupplierRecords entry/view
  LabSupplierDetail entry/view
  LabTracker entry/view
  LabOrderDetailDrawer
  LabOrderFormModal
  api adapter / DTO mapping
```

Execution order:

1. Audit the active migrated Lab components and list every demo callback.
2. Wire Lab Supplier Records to the shared Supplier API.
3. Wire the supplier detail page to existing Lab Order data only.
4. Wire real Lab Tracker reads, filters, status changes, and cancellation.
5. Wire New Lab Order and Edit Lab Order forms to the existing Lab Order
   commands.
6. Keep finance payments and statements exclusively in Finance.
7. Only after this Lab slice is accepted, connect Work Entry's Imaging/Rx/Lab
   form to create the same `lab_orders` records.

## 9. Acceptance and verification

### Manual end-to-end check

1. Create a `lab` supplier and confirm it appears in Lab Supplier Records.
2. Open its detail page; verify its identity and an empty Lab Orders Sent state
   with no finance cards, statement, or payment controls.
3. Create a lab order for a real patient and case; confirm it appears in Lab
   Tracker and the supplier's Lab Orders Sent tab.
4. Move it through sent, received, and fitted; refresh after every step.
5. Record any invoice or supplier payment only in Finance and verify it does
   not introduce financial data into Lab Supplier Detail.
6. Deactivate the supplier; confirm historical records remain visible but new
   order selection rejects it.
7. Confirm a signed-in clinic can never read or modify another clinic's Lab,
   Supplier, Purchase, or Payment records.

### Required automated/static checks

```text
npm run typecheck
npm run lint
npm run build:staging
npm --prefix apps/platform-worker run check
npm --prefix apps/platform-worker test
```

Also verify missing authentication, tenant isolation, role denial, invalid
supplier type, invalid patient/case relationship, idempotency replay,
row-version conflict, cancellation handling, and transaction rollback.

## 10. Explicit exclusions for this phase

- No Firebase/Firestore or Cloudinary data access.
- No direct browser D1/R2 calls.
- No duplicate supplier, invoice, payment, balance, or statement model.
- No patient billing, payment collection, or treatment-stage finalisation.
- No redesign of the migrated Lab UI.
- No deployment, push, or merge unless separately requested. This execution was
  separately approved: commit `f6a3fc0` was pushed to `cloudfare-staging`, the
  staging Worker deployment completed successfully, and the controlled clinic
  upgrade completed successfully.
