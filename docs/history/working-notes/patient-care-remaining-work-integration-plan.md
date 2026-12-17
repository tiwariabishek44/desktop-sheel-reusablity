# Patient Care Remaining Workspace Integration Plan

**Status:** implementation, staging schema rollout, Worker deployment, frontend
release, and authenticated end-to-end API acceptance are complete. Final
logged-in visual review remains.
**Scope:** X-ray imaging/private media, Follow-ups, Patient Detail read models
and tabs, Patient Billing Ledger, and their integration with the existing Work
Entry and Lab flows.
**Last updated:** 2026-09-28

## 1. Purpose, authority, and boundaries

This document is the implementation checklist for the remaining patient-care
workspace work after Patient Registration, Case creation, Work Entry foundation,
and the Lab integration work.

It is a working source of truth for this delivery slice. Sections 5–10 preserve
the target contracts and guardrails; the live completion status and ordered
execution queue are sections 3 and 11. It does **not** replace
the canonical architecture or accepted data-model decisions. If this plan
conflicts with a canonical document, the canonical document wins and this plan
must be updated before implementation proceeds.

Primary references:

- [`09-patient-care-data-model.md`](../../system/detailed-architecture/09-patient-care-data-model.md)
- [`04-r2-private-storage-architecture.md`](../../system/detailed-architecture/04-r2-private-storage-architecture.md)
- [`07-finance-data-model.md`](../../system/detailed-architecture/07-finance-data-model.md)
- [`02-worker-api-and-authorisation-architecture.md`](../../system/detailed-architecture/02-worker-api-and-authorisation-architecture.md)
- [`patient-care-frontend-worker-integration-plan.md`](patient-care-frontend-worker-integration-plan.md)
- [`work-entry-clinical-workflow-integration-plan.md`](work-entry-clinical-workflow-integration-plan.md)
- [`lab-tracker-supplier-integration-plan.md`](lab-tracker-supplier-integration-plan.md)

The architecture boundary remains:

```text
Browser UI
  -> Firebase ID token
  -> Cloudflare Worker: tenant resolution, capability, validation, audit
  -> authorised Clinic D1 and private R2
```

The browser is a presentation client. It must never select a tenant/database,
access Firestore, access D1 directly, receive R2 bucket credentials, create a
trusted media key, calculate authoritative clinical charges, or claim a
clinical/financial write succeeded before the Worker confirms it.

### 1.1 In scope

1. Persisted private X-ray/media upload, view, replacement, and withdrawal.
2. A real Follow-ups operational queue and patient-specific follow-up history.
3. Patient Detail as the trusted read workspace for profile, safety alerts,
   clinical history, media, lab, prescriptions, follow-ups, and ledger data.
4. Patient Billing Ledger summary, statement, payment handoff, and audited
   correction/reversal behaviour.
5. Required D1 migrations, Worker routes, API client adapters, and staging
   verification.

### 1.2 Explicit exclusions

- No direct Firestore, Cloudinary, public R2 URLs, or browser-side database
  writes.
- No new generic `clinical_visits` table. The Clinical Timeline is a Worker read
  projection from canonical clinical facts.
- No duplicate lab supplier, lab financial ledger, patient ledger, or X-ray
  table.
- No hard delete for clinical, media, or financial history.
- No change to the active Finance ownership model: Finance owns supplier bills,
  supplier payments, and supplier balances.
- No Super Admin UI redesign. Tenant provisioning only needs to apply every
  Clinic D1 migration for a future clinic.

## 2. Product decisions already agreed

| Decision | Implementation consequence |
| --- | --- |
| The migrated staging UI is the visual reference. | Preserve screens, tables, drawers, filters, labels, navigation, modals, and interactions unless a component cannot be safely backed by the Worker. |
| Patient registration uses `age_years`. | Keep age as the active UI and write field; do not reintroduce mandatory DOB. Existing legacy DOB storage is not the active product input. |
| Shared phone numbers are allowed. | Patient phone is searchable contact data, not a unique identity constraint. |
| Work Entry is case-first. | A Work Entry row represents one chief complaint/case and shows its patient. |
| Case doctors are selected in Patient & case. | Completed stages record actual selected doctor staff IDs; a static intake doctor is not authoritative clinical attribution. |
| Payment is separate from clinical work. | Completing stages creates charges. Recording a patient payment is a separate finance command and must not roll back completed work. |
| Lab orders are clinical; lab bills/payments are Finance. | One `lab_orders` record links patient/case/supplier. Supplier balance is built from Finance purchases and payments. |
| A Follow-up belongs to its own lifecycle. | UI mutations must use `followUpId`, never `patientId`, because one patient can have many follow-ups. |
| Financial and clinical facts are auditable. | UI actions called Edit/Delete become explicit correction, reversal, withdrawal, cancellation, or supersession flows. |

## 3. Current state and active remaining queue

### 2026-09-28 completion snapshot

The bounded implementation queue is complete: periodontal and canal
records, prescription correction/withdrawal, pending-plan cancellation,
versioned patient/case amendments, private-media replacement, ledger payment
handoff and correction/reversal, Follow-up contact/reschedule/caught/cancel
actions, Patient Payments, and the Treatment Progress projection are all
Worker-backed. The staging clinic is aligned through migration
`2026.09.28.12`, the Worker and frontend are deployed, and the complete
authenticated persistence/authorisation acceptance runner passes. Only the
final logged-in visual review remains.

The main delivery work is no longer a blank-schema exercise. The core Work
Entry, Follow-ups, and Patient Detail paths are persisted through the Worker
and Clinic D1. The open work is the bounded set below, plus proving the exact
staging deployment matches the local contracts.

| Area | Delivered and persisted | Remaining work |
| --- | --- | --- |
| Patient registration, case, and protocol attachment | Registration, case creation, selected case doctors, patient-specific protocol/stage attachment, versioned profile/case amendments, and staging idempotency reload are verified. | Final logged-in visual review only. |
| Work Entry finalisation | Screening odontogram, periodontal charts, canal measurements, selected treatment stages, actual doctor attribution, explicit work date, clinical completion, and single charge creation are verified in staging. | Final logged-in visual review only. |
| Lab | Case lab-order creation/cancellation and Lab Tracker lifecycle use the existing Worker/D1 records. Patient Detail is deliberately read-only. | Do not add patient-detail mutation controls unless a safe explicit command is introduced. |
| X-ray/private media | Private-R2 upload, finalise/replay, authorised binary view, metadata reload, and staff-document equivalents pass against the deployed Worker and private R2 binding. | Final logged-in visual review only. |
| Prescriptions | Work Entry creates immutable prescriptions using an explicitly selected case doctor; staging creation and Patient Detail reload pass. | Final logged-in visual review only. |
| Follow-ups | Create/replay, queue reload, call, reschedule, stale-version rejection, and caught lifecycle pass in staging. | Final logged-in visual review only. |
| Patient Detail | Core profile/safety alerts, Treatment Plan, odontogram, notes, prescriptions, follow-up history, lab, X-ray, and the populated Clinical Timeline all return successfully in staging. | Final logged-in visual review only. |
| Billing Ledger | Clinical charge idempotency, payment replay, correction, reversal, running balance, Patient Payments, and Transaction Record pass in staging. | Final logged-in visual review only. |
| Staging | Clinic D1 is at `2026.09.28.12`; Worker run `36389521397`, schema run `36390380776`, and frontend run `36389863121` succeeded. Acceptance run `MUKWXQ1H` passed at Worker commit `9e388e5`. | Hard-refresh and complete the logged-in visual walkthrough. |

### 3.1 Root causes to avoid repeating

1. UI migration was intentionally completed before all trusted API contracts
   existed. Visual completeness must not be mistaken for persisted behaviour.
2. The migrated media adapter originally retained Cloudinary-shaped fields such
   as `secureUrl` and `publicId`. They have now been removed from the active
   runtime; private-R2 metadata ids plus Worker-authorised views are the only
   supported contract.
3. Follow-up actions are currently modelled around the patient in some UI paths.
   That fails as soon as a patient has more than one scheduled follow-up.
4. A local staging build is not evidence that the deployed staging Worker has
   the same route set or D1 migration level. The observed `Route not found`
   banner must be traced to one request and resolved before new UI scope grows.
5. Each delivery phase below must be verified and committed as a scoped
   checkpoint before widening again.

## 4. Target connected workspace

```text
Patient
  -> chief complaint / case
      -> patient-specific treatment protocols and stages
      -> charts and measurements
      -> private X-rays/media
      -> prescriptions
      -> lab orders -> Lab Tracker -> Finance supplier statement
      -> completed stages -> patient-ledger charges -> current due
      -> follow-ups -> operational follow-up queue

Patient Detail is the read workspace for these records.
```

The same authoritative record must be visible in all relevant places. The UI
must not duplicate it into a second React-only store.

## 5. X-ray and private media integration

### 5.1 Canonical data and lifecycle

Use the existing `patient_media_assets` table. It holds the metadata required
for a media asset: patient, optional case, category/type, captured date,
filename, MIME type, size, checksum, Worker-generated object key, lifecycle
status, actor, replacement relationship, version, and timestamps.

The file bytes live only in private R2. The lifecycle is:

```text
select file
  -> Worker upload intent and pending metadata
  -> authenticated Worker upload to one Worker-authorised R2 object
  -> Worker finalisation and verification
  -> active metadata record
  -> authenticated Worker binary view
  -> withdraw or replace through audited Worker commands
```

### 5.2 Worker contract

Adopt one route family before implementation and use it consistently. The
recommended contract is:

```text
POST /v1/patient-media/upload-intents
PUT  /v1/patient-media/:mediaId/content
POST /v1/patient-media/:mediaId/finalise
GET  /v1/patients/:patientId/media?type=xray&chiefComplaintId=
POST /v1/patient-media/:mediaId/view
POST /v1/patient-media/:mediaId/withdraw
POST /v1/patient-media/:mediaId/replace
```

The Worker must validate:

- Firebase identity, tenant, capability, and actor;
- patient and optional case relationship;
- permitted media category;
- MIME type and size limits;
- idempotency and finalisation state;
- ownership before returning private view/download bytes.

Default limits follow the architecture: JPEG/PNG/WebP up to 10 MB; PDF up to
25 MB where the selected category permits it. R2 object keys are generated by
the Worker and are never durable browser data. The active implementation uses
the private R2 binding and authenticated Worker upload/view routes, so it does
not depend on R2 S3 signing credentials.

### 5.3 Frontend wiring

Keep the migrated Imaging UI: upload drop area, selected-film list, labels,
preview/gallery, and remove interaction. Replace only its internals:

1. Request intent before upload.
2. Show upload/finalise progress and a visible retry state.
3. Use a temporary browser blob URL only for immediate preview.
4. Finalise through the Worker and reload media metadata.
5. Request authenticated private bytes only when the user opens an image, then
   display them through a temporary browser blob URL and revoke it on cleanup.
6. Map the current legacy view model to `mediaId`, `displayFileName`,
   `capturedOn`, `status`, and temporary `viewUrl`; remove active dependency on
   `secureUrl`, `publicId`, and Cloudinary semantics.
7. Withdraw rather than hard delete. Replacing an image creates a linked new
   version.

### 5.4 Shared visibility

A finalised X-ray must appear after refresh in:

- Work Entry -> Imaging, Rx & Lab;
- Patient Detail -> X-Ray Imaging;
- Patient Detail -> Clinical Timeline.

## 6. Follow-ups integration

### 6.1 Required behaviour

The Follow-ups page remains the migrated visual design: Today/This Week/
Upcoming/Missed cards, search, day controls, table, call/no-response/caught
controls, Reschedule, and Detail.

It becomes an operational queue driven by real Clinic D1 records:

- follow-ups created from Work Entry appear after Worker confirmation;
- the Worker calculates status buckets in the clinic timezone;
- rows show the real patient, linked case, due date/time, reason, and relevant
  clinician/request context;
- every action targets `followUpId` and has visible loading/success/error state;
- Patient Detail shows the same patient's history using the same DTOs.

### 6.2 D1 additions

Keep `follow_ups` as the source record. Add an additive migration for a contact
event history:

```text
follow_up_contact_events
  follow_up_contact_event_id
  follow_up_id
  event_type: called | no_answer | caught | note
  happened_at
  actor_staff_id
  note
  created_at
```

Add an operational index suitable for the clinic queue, for example:

```text
(status, due_on, due_time)
```

Rescheduling changes the scheduled due values using row-version protection and
adds an audit event that preserves the prior schedule. Cancellation, missed,
and caught states remain history; they are not deleted.

### 6.3 Worker contract

```text
GET   /v1/follow-ups?bucket=&date=&q=&cursor=
GET   /v1/follow-ups/:followUpId
GET   /v1/patients/:patientId/follow-ups
POST  /v1/follow-ups/:followUpId/contact-events
PATCH /v1/follow-ups/:followUpId/schedule
PATCH /v1/follow-ups/:followUpId          # pending recall: date, time, and reason
POST  /v1/follow-ups/:followUpId/caught
POST  /v1/follow-ups/:followUpId/cancel
```

The queue DTO must include the counts and rows produced by the same server-side
rules. React must not separately calculate missed/upcoming counts from a partial
page of rows.

## 7. Patient Detail workspace

### 7.1 Design and loading model

Preserve the migrated Patient Detail shell, side navigation, cards, tables,
drawers, and global back-button placement. Add the Billing Ledger tab shown in
the staging reference.

Do not return a raw all-history database dump when the detail workspace opens.
Load a compact patient summary first, then load individual tabs lazily.

```text
GET /v1/patients/:patientId
  -> identity, contact, safety alerts, balance, open-case summary,
     active-plan summary, next follow-up summary
```

Recommended lazy read routes:

```text
GET /v1/patients/:patientId/notes
GET /v1/patients/:patientId/timeline
GET /v1/patients/:patientId/odontogram
GET /v1/patients/:patientId/periodontal-chart
GET /v1/patients/:patientId/treatment-plans
GET /v1/patients/:patientId/lab-orders
GET /v1/patients/:patientId/media?type=xray
GET /v1/patients/:patientId/prescriptions
GET /v1/patients/:patientId/follow-ups
GET /v1/patients/:patientId/ledger
```

### 7.2 Tab contracts

| Tab | Data source and required behaviour |
| --- | --- |
| Patient Profile | Patient core, medical profile, allergies, and preferred language; `PUT /v1/patients/:patientId/profile` uses patient/profile row versions; age uses `age_years`; safety banner derives from stored data. Case clinicians remain case-scoped in Work Entry. |
| Patient Notes | Append/correct/withdraw record, actor and time; no hard delete. |
| Clinical Timeline | Worker projection from cases, stage completion, chart changes, canal sessions, prescriptions, lab orders, follow-ups, media and allowed ledger events. |
| Odontogram | Reuse existing persistent GET/PUT routes and append-only/supersession behaviour. |
| Periodontal / Canal | Add read/write contracts when those currently migrated UI paths are activated. |
| Treatment Plan | Read patient-specific protocols/stages and their actual status; never treat a reusable template as patient history. |
| Lab | Reuse authoritative Lab Order APIs, filtered by patient. |
| X-Ray Imaging | Use private R2 metadata/view workflow from section 5. |
| Prescriptions | Add persistent read/create/correction flow for header/items, linked to patient and optional case. |
| Follow-Ups | Use the same real follow-up records and actions as section 6. |
| Billing Ledger | Use Worker-calculated ledger summary and statement from section 8. |

## 8. Patient Billing Ledger

### 8.1 Ownership and data model

The existing `patient_ledger_entries` and `patient_account_balances` are the
only patient-finance records required.

- Work Entry finalisation creates authoritative positive charge entries from the
  Worker-validated visit price and persists that final price on the completed
  patient-specific stage.
- An authorised payment flow creates an immutable payment entry. Admin and
  Reception access and presentation are governed by
  `../../system/detailed-architecture/11-clinic-role-access-management.md`.
- The Worker updates the balance cache in the same transaction.
- The browser may submit a whole-NPR stage price entered by the clinic user, but
  the Worker validates and commits it atomically. The browser never calculates
  an authoritative due, discount, receipt, running balance, or payment result.

### 8.2 Read model

```text
GET /v1/patients/:patientId/ledger?month=&cursor=
```

Return a bounded, Worker-calculated DTO:

```text
summary:
  totalBilled
  totalCollected
  outstandingDue

entries:
  ledgerEntryId
  entryDate
  type: charge | payment | reversal | correction
  forLabel
  paymentMethod
  discountAmount
  amount
  runningBalance
  correction/reversal metadata
  rowVersion
```

Use a database index appropriate for stable patient-ledger pagination, for
example `(patient_id, entry_date, recorded_at, patient_ledger_entry_id)` if the
existing index does not satisfy the final query plan.

### 8.3 UI and financial controls

Keep the staging Billing Ledger presentation:

- Total Billed, Total Collected, Outstanding Due cards.
- Record Payment panel/modal.
- Month filter and paged statement table.
- Date, Type, For, Method, Discount, Amount, Balance and Action positions.

The legacy pencil/trash visuals cannot mean ordinary mutable edit/delete.
Replace them with clear **Correct** and **Reverse** actions, retaining the
table placement where useful. A reversal/correction requires a reason and
creates a linked history record; it never destroys the original financial fact.

Recommended commands:

```text
POST /v1/patients/:patientId/payments
POST /v1/patient-ledger/:ledgerEntryId/correct
POST /v1/patient-ledger/:ledgerEntryId/reverse
```

## 9. Prescription, chart, and lab continuation

### 9.1 Prescriptions

The existing `prescriptions` and `prescription_items` foundation should be
used. Required first routes:

```text
POST /v1/prescriptions
GET  /v1/patients/:patientId/prescriptions
```

Each prescription carries patient, optional case, prescriber, item details,
directions, actor and recorded time. The UI can retain allergy warnings, but
the Worker persists the clinical action and returns stored safety context.

### 9.2 Charts and measurements

Odontogram persists through existing Worker reads/writes. Periodontal and canal
UI must not be presented as saved until corresponding role-protected Worker
routes exist. Conditions and corrections remain append-only/superseding rather
than destructive edits.

### 9.3 Lab relationship

Lab is governed by `lab-tracker-supplier-integration-plan.md`:

```text
case lab order
  -> Lab Tracker lifecycle: sent -> received -> fitted
  -> Finance lab-service purchase / supplier payment
  -> Lab Supplier statement and balance
```

Patient Detail only reads the same order records; it does not calculate a
separate lab balance or copy lab data locally.

## 10. Worker-wide implementation rules

Every material command in this plan must have:

1. Firebase identity validation.
2. Clinic tenant resolution inside the Worker.
3. Capability and role enforcement.
4. Request validation and relationship checks.
5. Actor audit evidence.
6. Actor-scoped idempotency where a retry could create a duplicate fact.
7. Row-version checks for mutable patient, case, follow-up, and lab updates.
8. Transactional balance/charge effects where finance is affected.
9. Explicit, user-visible safe errors for validation, conflict, unauthorised,
   unavailable, and retryable failures.

## 11. Delivery phases and commit boundaries

### Phase A — Staging contract and deployment alignment (first)

**Database / migration**

- Compare the local migration ledger with the deployed staging Clinic D1
  database; apply only missing additive migrations and verify existing patient
  rows remain readable.

**Worker API and validation**

- Capture the exact request that produced the Work Entry `Route not found`
  banner, including method, path, and safe response details.
- Compare it with the local Worker route contract, fix the route/version/config
  mismatch, and deploy the verified Worker to staging.

**UI wiring**

- Confirm the staging flavour targets the intended Worker base URL and that
  unavailable/validation/conflict failures remain visible but safe.

**Acceptance / checkpoint**

- A fresh staging-flavour session at `/clinic` loads Work Entry without the
  banner; patient/case list, create, and detail reads use the deployed Worker.
- Commit deployment-alignment source/config changes separately from feature
  work. Do not stage user environment files.

### Phase B — Periodontal chart persistence

**Database / migration**

- Reuse `periodontal_chart_entries`; add an index only after a concrete patient
  history query demonstrates the need. Do not create duplicate chart storage.

**Worker API and validation**

- Add patient/case-scoped read and append-only record commands with FDI tooth,
  site, measurement, actor, capability, tenant, and relationship validation.
- Reject records for an unrelated case/patient and preserve audit history
  rather than overwriting clinical facts.

**UI wiring**

- Enable the Work Entry periodontal controls only after those contracts exist.
- Render the persisted current snapshot/history in Patient Detail and add the
  corresponding Timeline projection.

**Acceptance / checkpoint**

- A permitted clinician saves a chart, refreshes, sees the same data in both
  workspaces, and a cross-tenant or mismatched-case request is denied.

### Phase C — Canal measurement and treatment records

**Database / migration**

- Reuse the existing canal measurement/record tables; migrate only additive
  fields or indexes required by the agreed query and audit contracts.

**Worker API and validation**

- Add commands scoped to a patient-specific eligible protocol, selected active
  case doctor, tooth/root, and case. Validate lifecycle and measurement ranges
  before recording immutable clinical facts.

**UI wiring**

- Wire the root-canal Work Entry drawer to those commands and present the
  persisted read model in Patient Detail. Keep controls disabled for an
  ineligible protocol/case.

**Acceptance / checkpoint**

- Refresh-safe records appear for the correct case only; attempts using the
  wrong doctor, tooth, patient, or case are rejected and audited.

### Phase D — Explicit corrections and controlled amendments

**Database / migration**

- Use existing audit/version patterns; add a migration only for an indispensable
  correction/supersession relation.

**Worker API and validation**

- Add prescription withdrawal/correction, pending-stage protocol
  amendment/cancellation, and versioned patient/case profile amendment
  commands. Issued prescriptions and completed stages are never edited in
  place.

**UI wiring**

- Replace any apparent Edit/Delete operation with explicit, labelled
  withdraw/correct/cancel actions and show case-doctor attribution from the
  persisted source.

**Acceptance / checkpoint**

- Each mutation carries actor, reason, time, idempotency, and row-version
  evidence; the original fact remains readable in audit/history views.

### Phase E — Media replacement and patient finance actions

**Database / migration**

- Retain the existing media version/replacement relationship and patient-ledger
  model. Add no parallel media or finance table.

**Worker API and validation**

- Implement R2 media replacement as a new linked asset followed by audited
  withdrawal/supersession of the old one. Add a dedicated patient-payment
  handoff and correction/reversal commands with transactional ledger effects.

**UI wiring**

- Enable replacement only after the new private asset finalises. Expose payment
  and financial correction actions only through the dedicated finance command,
  never as an edit to a clinical charge.

**Acceptance / checkpoint**

- Media remains private and reloadable after replacement; a payment and a
  permitted reversal update the statement/current due without duplicating
  charges or deleting history.

### Phase F — Full regression, staging rollout, and release evidence

- Run `npm run typecheck`, `npm run lint`, `npm run build:staging`, Worker
  checks/tests, migration upgrade checks, and the security sweep in section 13.
- Run the full browser path against the deployed staging Worker: register/find
  patient, create case, chart, protocol, X-ray, lab, prescription, work-date
  and doctor-attributed completion, follow-up, Patient Detail reads, ledger,
  sign-out/sign-in persistence.
- Deploy the Worker only after the deployment-alignment gate passes; record the
  deployed version, migration level, and browser evidence in the release
  checkpoint.

**Exit:** all enabled Patient Care controls are Worker-authoritative,
refresh-safe, tenant-isolated, auditable, and verified against staging—not only
against localhost.

## 12. Database rollout and tenant impact

Any new migration must be additive, versioned, and run in this order:

1. Apply to a fresh Clinic D1 database.
2. Apply to the existing populated staging clinic.
3. Verify expected tables/indexes and existing patient records.
4. Confirm tenant provisioning applies the full migration sequence for every
   future clinic.

This requires no Super Admin interface change. It only requires that the
existing clinic-migration runner is up to date. The existing `age_years`
migration remains part of the full migration sequence for future tenants.

## 13. Definition of done and verification

### 13.1 Static and build validation

```text
npm run typecheck
npm run lint
npm run build:staging
```

### 13.2 Worker/API verification

Use authenticated staging-safe API checks without exposing credentials in logs.
Verify:

- tenant isolation and capability denial;
- idempotent retry of clinical completion, payment, upload finalisation, and
  follow-up creation;
- row-version conflict behaviour;
- no duplicate clinical stage charge;
- media ownership, size/type validation, and cross-tenant view denial;
- follow-up status transition and reschedule audit history;
- ledger statement totals/running balance/correction/reversal behaviour.

### 13.3 Full browser acceptance flow

1. Register and find a patient.
2. Create a case and attach a treatment protocol.
3. Save chart data.
4. Upload and then reload an X-ray.
5. Add a prescription and lab order.
6. Advance the lab order through its permitted status journey.
7. Record completed patient-specific stages.
8. Confirm the corresponding patient charge in Billing Ledger.
9. Record payment and verify outstanding due changes.
10. Create a follow-up and verify it appears in the correct operational bucket.
11. Open Patient Detail and verify each relevant tab reads the same persisted
    data.
12. Sign out, sign back in, and confirm persistence.

### 13.4 Security sweep

Before merging or deployment, confirm that active runtime paths contain no:

```text
firebase/firestore import
direct Firebase browser database usage
Cloudinary upload/storage flow
public R2 media URL
browser-selected tenant/database/object key
browser-authoritative clinical or financial command
```

## 14. Implementation handoff rule

Do not start a later phase merely because its UI exists. A phase begins only
after its prior API/schema contract is agreed and ends only after its records
persist, reload, appear in every designated read surface, and pass the stated
security checks.
