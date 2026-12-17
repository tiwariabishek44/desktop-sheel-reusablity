# Work Entry clinical workflow integration plan

## Status and purpose

This document defines the next Work Entry implementation after patient/case intake.
It preserves the migrated staging UI while replacing legacy browser-only state and
Firebase-era writes with the current Clinic Worker and Clinic D1 model.

The approved design work for removing the per-tab save gates and introducing one
final clinical commit is maintained in
[`work-entry-single-commit-plan.md`](work-entry-single-commit-plan.md). Until
that plan is implemented, this document's existing independent-save behaviour
remains the active runtime contract.

The workflow begins when a clinician opens an existing chief-complaint case from
**Work Entry**. It covers the four Work Entry steps:

1. Patient & case
2. Chart & plan
3. Imaging, Rx & lab
4. Today & payment

There is deliberately no Work Entry review step. Patient payment collection is
available in the final Work Entry step, while supplier accounting remains in
Finance. Clinical completion, patient payment, and follow-up remain separate
Worker commands even though the UI presents them in one step.

## Product decisions

1. The Work Entry table is case-first, not patient-first. Each row represents one
   chief complaint/case and displays its associated patient.
2. A case with no attached protocol can still be opened. It uses the same migrated
   form layout to complete patient/case information and begin planning.
3. Patient & case remains editable. Save and Chart & plan are displayed together;
   only the valid action is enabled:
   - show/enable **Save** when required data is incomplete or has unsaved changes;
   - enable **Chart & plan** after data is valid and saved;
   - saving remains on the current step and shows a success notification.
4. Case doctor(s) are selected in Patient & case. A completed stage is attributed
   to one or more selected active doctor staff profiles.
5. A protocol template is not itself clinical history. Adding it to a case copies
   its stages into patient-specific case stages. Completed stages and their fixed
   prices are immutable clinical/financial facts.
6. Images are private assets. No Cloudinary, public image URLs, browser-selected
   tenant database, or direct Firestore access is allowed.
7. An open case uses **Today & payment**. An in-progress case uses **Recall &
   payment**. Both surfaces load the authoritative patient ledger balance and
   reuse the same whole-NPR payment validation and payment-method vocabulary.

## Current foundation

The active Clinic Worker already provides these safe foundations:

- Patient search and patient core reads.
- Case worklist and single-case reads.
- Case creation, case reopen, case completion, and patient/case update.
- Patient-specific protocol attachment.
- Clinical stage finalisation with doctor attribution and server-side charge
  creation.
- Patient ledger reads and idempotent payment/discount recording.
- Follow-up creation.
- Lab-order list/create/update routes.
- Persistent screening-odontogram reads and saves. The Worker records a new
  append-only condition entry and supersedes an older active condition when a
  clinician corrects it.

Clinic D1 already contains the main patient-care tables:

```text
patients
patient_medical_profiles
patient_allergies
chief_complaints
chief_complaint_treatment_protocols
chief_complaint_treatment_protocol_stages
chief_complaint_treatment_protocol_stage_completed_doctors
odontogram_entries
periodontal_chart_entries
canal_measurement_sessions + canal_measurement_records
patient_media_assets
prescriptions + prescription_items
lab_orders
follow_ups
patient_ledger_entries
```

The current database stores `age_years` for new patient registration. This plan
does not reintroduce date of birth as a required UI or data requirement.

## Data ownership and routing

```text
Browser UI
  -> Firebase identity token
  -> Clinic Worker (tenant, actor, capability, validation, audit)
  -> selected Clinic D1 database / private R2 object
```

The browser supplies user input and IDs from the Worker read model. The Worker
resolves the clinic and actor, validates relationships and staff type, calculates
authoritative charges, and records audit/idempotency evidence.

The primary clinical link is:

```text
patient -> chief complaint/case -> patient-specific protocol -> patient-specific stage
```

Odontogram, periodontal, canal, prescription, lab order, and follow-up records
must all carry the selected patient and, where applicable, the selected case.

## UI-to-backend integration

### 1. Patient & case

**Preserved UI**

- Patient demographics and emergency contact.
- Medical history, allergies, risk flags, and safety alert banner.
- Chief complaint, case opening date, and case doctors.
- Existing migrated layout, labels, colours, and dynamic Save / Chart & plan
  controls.

**Worker / data behaviour**

- Read the selected case with `GET /v1/chief-complaints/:id/work-entry` and the
  patient core record.
- Persist edits through `PUT /v1/chief-complaints/:id/work-entry`.
- Send expected row versions for patient, medical profile, and case.
- Validate that selected doctors are active staff of type `doctor`.
- Keep the medical safety alert derived from the saved allergy/profile data.

**Acceptance**

- Saving does not navigate away.
- A stale concurrent edit receives a visible conflict/reload message.
- A saved case reloads with exactly the stored patient, complaint, and doctors.

### 2. Chart & plan

**Preserved UI**

- Screening odontogram, tooth-condition palette, tooth detail panel, and
  whole-mouth/arch procedure controls.
- Treatment protocol selection and patient-specific stage presentation.
- Existing back/next positions and global action buttons.

**Implemented Worker work**

- Read attached patient-specific protocols and stages as part of the Work Entry
  case DTO.
- Attach a treatment template with
  `POST /v1/chief-complaints/:id/treatment-protocols`; the Worker copies the
  selected template stages and their prices into the case.
- Read and save the screening odontogram through
  `GET` / `PUT /v1/patients/:patientId/odontogram`. Each tooth/slot condition
  is append-only; corrections supersede a prior active entry rather than
  overwriting clinical history. The current migrated screening chart presents
  one selected condition per tooth, while the storage contract remains
  slot-aware for future chart expansion.

**Remaining Worker work**

- Add periodontal and canal-measurement commands/read models when their existing
  UI is reached. Canal entries must be linked to an eligible root-canal case
  protocol and an actual doctor.

**Data contract requirement**

Today's-work finalisation must target the patient-specific stage ID returned by
the case DTO, or use an equally unambiguous Worker-validated mapping. The client
must never treat a source/template stage as an independently mutable patient
record.

### 3. Imaging, Rx & lab

**Preserved UI**

- Radiograph drop area and film list.
- Prescription quick choices, medication form, and listed items.
- Lab work form: procedure/work, tooth, shade, active lab supplier, notes, and
  added lab order list.

**Imaging**

- Replace legacy image URL/public-ID fields with Worker-issued private R2 upload
  intent, upload finalisation, authorised view, and controlled withdrawal.
- Store only image metadata and generated object keys in `patient_media_assets`.
- Do not use Cloudinary, public URLs, or direct browser storage credentials.

**Prescription**

- Add Worker read/create routes for prescription headers and items.
- Retain the allergy warning in the UI. The Worker records the action and warns
  from stored safety data; clinical judgement remains with the clinician.

**Lab handoff**

- Fetch active Finance suppliers whose type is `lab` or `both`.
- Pass those suppliers into the existing Lab Work UI; do not use static or local
  supplier data.
- Create/update orders through the existing Lab Order Worker routes with patient,
  case, supplier, work, tooth, shade, and notes.
- A successfully created order must appear in Lab Tracker immediately.
- Supplier bill, balance due, payment, and account statement remain in the Lab
  Supplier/Finance workflow described in
  `lab-tracker-supplier-integration-plan.md`.

### 4. Today & payment / Recall & payment

**Preserved UI**

- Pending-stage checklist.
- Doctor attribution controls.
- Optional visit note and follow-up controls.
- Payment summary and collection controls above the existing follow-up area.
- Existing table/cards and visual completion state.

**Patient payment controls**

- Previous due, today's charges, outstanding balance, discount, payable today,
  paid today, and payment method are shown in the final step.
- The browser may preview today's selected charges, but it must load the current
  outstanding balance from `GET /v1/patients/:patientId/ledger`.
- Payment and discount are submitted through
  `POST /v1/patients/:patientId/payments` after clinical finalisation.
- The Worker remains authoritative for current due and the generated receipt
  number. The browser does not create ledger rows or receipt claims.

**Worker finalisation behaviour**

The finalise command must atomically:

1. Validate patient, case, current stage state, doctor staff IDs, and capability.
2. Mark only the selected patient-specific pending stages as done.
3. Record the selected completing doctors.
4. Validate the entered whole-NPR visit charge (falling back to the stored
   case-stage price when no adjustment is supplied), persist it on the completed
   patient stage, and create one matching authoritative patient-ledger charge.
5. Return the updated case/status and current due read model.
6. Store idempotency and audit evidence.

Follow-up creation uses the existing Worker route and is a separate, idempotent
command linked to the patient and optional current case. It is not a payment
operation.

The combined final-step save uses one stable draft command root with distinct
suffixes for `_clinical`, `_payment`, `_followup`, and `_prescription`. A retry
therefore replays an already committed subcommand instead of duplicating a
charge, payment, follow-up, or prescription.

## New Worker endpoints required

The exact route names may follow the current feature style, but the required
capabilities are:

```text
GET  /v1/chief-complaints/:id/work-entry        # expanded case read model
GET  /v1/patients/:patientId/odontogram         # implemented
PUT  /v1/patients/:patientId/odontogram         # implemented
POST /v1/periodontal-chart-entries
GET  /v1/patients/:patientId/periodontal-chart-entries
POST /v1/canal-measurement-sessions
POST /v1/prescriptions
GET  /v1/patients/:patientId/prescriptions
POST /v1/patient-media/upload-intents
POST /v1/patient-media/:assetId/finalise
GET  /v1/patient-media/:assetId/view
POST /v1/lab-orders                           # already present; wire UI
POST /v1/clinical-work/finalise               # already present; align DTO/UI
GET  /v1/patients/:patientId/ledger            # already present; load balance
POST /v1/patients/:patientId/payments           # already present; record payment
POST /v1/follow-ups                           # already present; wire UI
```

All material writes require Firebase identity, Clinic Worker tenant resolution,
capability checks, request validation, actor-scoped idempotency keys, and audit
entries. Mutable profile/case edits use row versions. Completed clinical facts
are append-only or corrected through explicit controlled flows.

## Database work

1. Begin with the existing Clinic D1 patient-care tables; do not duplicate them.
2. Add an additive migration only where implementation proves a field, index, or
   relationship is missing for a new command/read model.
3. Keep age in `patients.age_years` for this product flow.
4. Do not alter Super Admin tenant creation for this feature. Existing tenant
   migration rollout provisions schema changes for both current and future
   clinics.
5. Never make browser-selected tenant/database identifiers part of the contract.

## Implementation order

1. **Contract and read-model pass** — define the full Work Entry case DTO,
   patient-specific stage identifiers, safety data, case doctors, and active lab
   suppliers.
2. **Chart & plan** — wire protocol attachment and odontogram persistence;
   verify reloading the case reproduces the chart and selected plan.
3. **Imaging, Rx & lab** — introduce private media and prescription commands,
   then connect real lab suppliers/orders to Lab Tracker.
4. **Today/Recall & payment** — align completion with the authoritative finalise
   command, refresh the ledger, record an optional patient payment/discount, and
   preserve the separate follow-up command.
5. **End-to-end verification** — create/open case, add a plan, record chart/Rx/
   lab data, complete selected stages, create a follow-up, reload all affected
   Work Entry/Lab Tracker/Finance read models.

## Explicit exclusions

- No Firebase Firestore reads or writes.
- No direct Cloudinary upload or browser storage flow.
- No new Super Admin or tenant-selection UI.
- No duplicate supplier balance/payment implementation in Work Entry.
- No browser-authored patient balance, ledger entry, or receipt number.
- No duplicate Finance, Staff, shell, or authentication migration.

## Completion criteria

- Every Work Entry action either persists through the Worker or visibly states it
  is not yet available; no clinical-looking silent no-op exists.
- Refreshing a case shows the stored patient/case, chart, plan, lab orders,
  prescriptions, follow-up, and stage status.
- Only the Worker creates auditable clinical completion and financial charge
  facts.
- Open and in-progress cases can record an optional payment/discount from their
  final Work Entry step without changing the existing follow-up behaviour.
- The migrated visual layout remains recognisably identical to staging except
  where removal of legacy Firebase/Cloudinary/payment behaviour requires a small
  change.
