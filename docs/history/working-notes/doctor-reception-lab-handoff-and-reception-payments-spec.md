# Doctor–Reception Lab Handoff and Reception Payments Specification

**Status:** approved implementation source of truth
**Target environment:** Cloudflare staging only
**Date:** 2026-10-02

## Implementation status

The first, frontend-only review phase is implemented in the staging codebase:

- Doctor Work Entry now presents the clinical lab-requirement UI without a supplier field.
- Lab Tracker presents the receptionist pending-assignment card and supplier-assignment modal.
- A clearly labelled browser-only preview bridge is used so both screens can be reviewed before the D1 migration and Worker routes exist.
- Reception now has a top-level Patient Payments navigation entry.

The preview creates no D1 records, makes no Worker changes, and is intentionally not a completed clinical workflow. Sections 3–8 remain required before the feature can persist real clinic data.

## 1. Purpose

Model the real clinic handoff agreed with the newly onboarded clinic:

| Role | Owns |
| --- | --- |
| Doctor | Clinical treatment and the clinical lab requirement: patient/case, tooth scope, procedure, shade, and clinical instruction. |
| Receptionist | New-patient work, patient payment collection, lab supplier selection, lab dispatch, and lab-status coordination. |

The application must enforce this separation in the Worker/API, not merely hide fields in the browser.

## 2. Target lab workflow

```text
Doctor records a clinical lab request in Work Entry
  -> Pending receptionist assignment
  -> Receptionist chooses supplier and sends it
  -> Sent -> Received -> Fitted
```

`cancelled` remains a terminal state. The target set of states is:

```text
pending_assignment | sent | received | fitted | cancelled
```

### Doctor experience

Within Work Entry, the doctor can create a **Lab requirement** for the selected patient and open case. It contains only:

- lab work/procedure;
- tooth or tooth scope;
- shade;
- clinical instruction/note.

The doctor must not see or submit a supplier, supplier payment, purchase, or patient-payment field. The doctor may see that a request is pending or its clinical progress, but does not operate the Lab Tracker or supplier-management workflow.

### Receptionist experience

Lab Tracker gets a prominent **Pending assignment** view/tab. Each pending row identifies the patient, record number, case, doctor-entered clinical requirement, and creation time.

Clicking a pending row opens the receptionist assignment modal. It shows the doctor-entered clinical fields as read-only and requires the receptionist to:

1. choose an active lab supplier;
2. confirm the sent date; and
3. optionally add a reception/dispatch note.

Saving this action assigns the supplier and changes the request to `sent`. Reception subsequently records `received` and `fitted` as it does today.

The Lab Tracker order list also needs a search field for patient name, record number, supplier, procedure, tooth, and status. The New Lab Order modal must use the server-backed patient lookup rather than downloading all Work Entry cases before filtering locally.

## 3. Database migration

Create the next ordered Clinic D1 migration. It must preserve every existing lab order and its audit history.

### `lab_orders` target shape

- Add `pending_assignment` to the status constraint.
- Allow `supplier_id` to be `NULL` only while the request is `pending_assignment`.
- Allow `lab_name_snapshot` to be `NULL` only while the request is `pending_assignment`.
- Preserve existing `lab_work_name`, `tooth_scope`, `shade`, `requested_on`, dates, creator/updater IDs, row version, and audit events.
- Split the current generic `note` into:
  - `clinical_note` — doctor instruction;
  - `reception_note` — supplier/dispatch coordination note.

Existing records must migrate without loss. Their existing `note` content is copied to `clinical_note`; `reception_note` starts `NULL`. Existing statuses keep their existing values.

Because SQLite/D1 cannot alter a `CHECK` constraint or remove `NOT NULL` directly, the migration should use a replacement table:

1. create `lab_orders_next` with the target constraint and nullable supplier fields;
2. copy/transform existing data;
3. validate row counts and required values for existing sent/received/fitted/cancelled records;
4. replace the old table and recreate required indexes; and
5. update `clinic_schema_meta` through the normal migration process.

Add indexes that support Lab Tracker queries, at minimum status/date ordering and patient lookup. Verify them against the final repository query shapes.

## 4. Worker/API contract

Do not weaken the existing tenant resolution, idempotency receipts, row-version checks, or audit events.

### New doctor command

`POST /v1/lab-requests`

Allowed role/capability: doctor and admin through a dedicated lab-request-create capability.

Input:

```json
{
  "patientId": "uuid",
  "chiefComplaintId": "uuid",
  "labWorkName": "PFM Crown",
  "toothScope": "46",
  "shade": "A2",
  "clinicalNote": "Match adjacent tooth shade"
}
```

The Worker validates that the patient/case is active and belongs to the authenticated tenant, writes a `pending_assignment` record, and records the authenticated doctor as creator. It must reject supplier, payment, dispatch, and status-control fields from this command.

### Receptionist assignment command

`POST /v1/lab-orders/:labOrderId/assign`

Allowed role/capability: receptionist and admin through Lab Tracker access.

Input:

```json
{
  "supplierId": "uuid",
  "sentOn": "YYYY-MM-DD",
  "receptionNote": "Pickup requested for afternoon",
  "expectedRowVersion": 1
}
```

It accepts only a `pending_assignment` request, verifies an active lab supplier, stores the supplier snapshot, moves status to `sent`, increments row version, and emits an audit event/idempotency receipt.

### Existing Lab Tracker commands

Existing list, update, cancellation, received, and fitted paths must be adapted to the new nullable fields and status but must not permit a doctor to assign suppliers or advance operational statuses. API response types expose `supplierId`/`labNameSnapshot` as nullable for pending records and expose both note fields.

All list/detail routes remain tenant-scoped. Pending rows must be returned to the receptionist Lab Tracker. A doctor-facing case response may expose only the clinical request and safe progress state; it must not expose supplier or financial controls.

## 5. Frontend changes

### Work Entry (doctor)

- Add the Lab requirement action/section within the existing clinical Work Entry flow.
- Pre-fill patient and case from the current Work Entry context; they are not selectable again.
- Show procedure, tooth scope, shade, and clinical note.
- Submit the doctor-only API command with an idempotency key.
- Show a clear confirmation: **“Sent to reception for lab assignment.”**
- Do not render supplier controls, financial controls, or patient-payment controls.

### Lab Tracker (reception)

- Add `Pending assignment` to the status tabs and counts.
- Add a searchable order table.
- Use the existing server patient search for any patient picker; do not fetch all case rows merely to filter in the browser.
- Use the assignment modal described in section 2. Clinical values are read-only there.
- Keep supplier selection and status transitions receptionist/admin-only.

### Navigation and Patient Payments (reception)

Add a top-level **Patient Payments** navigation item for receptionists. It routes to the existing `finance/patient-payments` workspace, not to the broader Finance menu.

The receptionist payment view must support only:

- patient lookup;
- outstanding balance and patient ledger reading;
- recording a patient payment; and
- payment history/receipt viewing.

It must not reveal General Expenses, Purchases, Products, Suppliers, Supplier Payments, Salary Payments, or Transaction Record administration. Doctors continue to have no patient-payment collection capability.

## 6. Permissions

Add/adjust capabilities so the backend and navigation agree:

| Capability / action | Admin | Doctor | Reception |
| --- | ---: | ---: | ---: |
| Create clinical lab request | yes | yes | no |
| Read doctor clinical lab progress for own workflow | yes | yes | no separate view required |
| Assign supplier / dispatch lab request | yes | no | yes |
| Mark received or fitted | yes | no | yes |
| Manage lab suppliers | yes | no | yes, through Lab Tracker only |
| Read patient outstanding balance | yes | no | yes |
| Collect patient payment | yes | no | yes |

The Worker is the authority. Browser navigation and disabled controls are usability measures only.

## 7. Acceptance criteria

1. A doctor can create a lab request from an active Work Entry case without seeing a supplier dropdown.
2. The created request appears for reception as `pending_assignment`, retaining exact patient, case, procedure, tooth, shade, clinical note, creator, and timestamp.
3. A receptionist can assign an active lab supplier and send the request; it becomes `sent` with an audit record.
4. A doctor API request that contains a supplier or tries to advance an operational status is rejected with `403`/validation failure.
5. A receptionist cannot alter doctor-owned clinical requirement fields through the assignment/status APIs.
6. Existing lab orders survive the migration with unchanged identifiers, dates, statuses, and data.
7. Reception sees a top-level Patient Payments link and can collect/see only patient-payment data; doctors cannot access or submit payment collection.
8. Lab Tracker order search works for patient name, record number, supplier, procedure, and tooth.
9. Both new commands are idempotent, row-version protected, tenant-scoped, and covered by Worker tests.
10. The full workflow passes in staging with separate doctor and receptionist accounts before any production decision.

## 8. Implementation order

1. Write migration and migration verification tests.
2. Update Worker types, repositories, validation, routes, capabilities, and unit/route-contract tests.
3. Build the doctor Work Entry lab-requirement UI.
4. Build Reception Lab Tracker pending/assignment/search UI.
5. Add the receptionist-only Patient Payments navigation entry and verify capability routing.
6. Run typecheck, lint, unit tests, local migration checks, and a staging role-to-role smoke test.

## 9. Out of scope for this change

- Production deployment or production data migration.
- Supplier invoice/payment workflow redesign.
- Changing the ownership of clinical treatment plans or Work Entry itself.
- Granting reception access to general Finance administration.

Any change to those items requires an explicit update to this specification before implementation.
