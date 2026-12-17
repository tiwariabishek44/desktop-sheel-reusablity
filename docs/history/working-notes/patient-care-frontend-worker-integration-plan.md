# Patient Care Frontend–Worker Integration Plan

**Status:** implementation plan for review  
**Scope:** New Patient, Work Entry, and Patient Record in the Cloudflare/Firebase Dental SaaS.  
**Authority:** This plan implements the canonical documents in
cloudfare-firebase-saas-architecture. It does not alter them.

## 1. Purpose

The staging-derived UI is the visual and workflow reference. The Cloudflare
Worker and Clinic D1 schema are the implementation target. We preserve useful
reception and chairside flow, but do not carry Firebase data shapes,
browser-trusted clinical writes, direct storage access, or legacy audit claims
into the new system.

    Browser UI
      -> Firebase ID token
      -> Cloudflare Worker: tenant resolution, capability, validation, audit
      -> authorised Clinic D1 and private R2

The browser never chooses a tenant, D1 binding, R2 object key, or role. It may
submit an operator-entered whole-NPR stage price, but the Worker owns validation,
the resulting ledger charge, and every auditable outcome.

## 2. Current starting point

| Layer | Current state |
| --- | --- |
| New Patient, Work Entry, Patient Record UI | Migrated staging presentation. New Patient now uses Worker-backed registration and pending-plan creation; Work Entry and Patient Record remain isolated browser-session adapters outside their delivered P1/P2 reads. |
| Clinic D1 schema | Patient, safety, complaints, patient-specific plans/stages, charts, files, prescriptions, lab, follow-ups, ledger, and balance tables are present in apps/platform-worker/migrations/clinic/0001_clinic_schema.sql. |
| Worker implementation | New Patient P1/P2 routes exist for patient search, intake, core confirmation, and opening a complaint with pending patient-specific protocol stages. Clinical completion, charges, payments, and all remaining patient-care subflows are not yet implemented. |
| Existing dependencies | Authenticated tenant resolution, Staff, Treatment Protocols, Finance foundation, idempotency, and optimistic concurrency patterns are available. |

## 3. Non-negotiable rules

1. Firebase Authentication is identity only. The Worker resolves clinic user,
   role, Clinic D1 binding, and R2 prefix.
2. Every material write has an idempotency key, validation, actor audit
   evidence, and a safe response.
3. Patient profile and active-plan updates use rowVersion conflict handling.
4. Final clinical and financial facts are append-only. Remove actions become
   retire, withdraw, amend, reversal, or correction as appropriate.
5. Money is whole NPR integers. The UI is never authoritative for a charge,
   balance, discount, receipt, or payment result.
6. Files use Worker-authorised R2 upload intent, finalisation, and view flows.
   No Cloudinary, direct R2, or public media URL remains.
7. Legacy PatientDetail, Case, Visit, ledger, and chart types are presentation
   adapters only. New Worker DTOs define the active API boundary.

## 4. One user flow, separate durable commands

The New Patient screen may retain its convenient one-screen workflow:

    Register patient -> open complaint -> copy pending treatment plan
    -> optionally record completed stages today -> optionally collect payment

This is one user flow, not one database write.

| User action | Worker command boundary | Result |
| --- | --- | --- |
| Save patient and proposed plan | Patient intake command | Patient, profile/allergies, complaint, and pending patient-specific stages are created. |
| Mark stages done today | Clinical-finalisation command | Completed stages, completing doctors, visit note, charge rows, and due cache are written in one transaction. |
| Receive payment or apply discount | Patient-payment command | Immutable payment/receipt row and updated due cache are written. |
| View payment history | Ledger read | Read-only ledger rows and current due are returned. |

If payment fails, the UI states that patient/clinical work was saved and offers
a payment retry. It does not roll back final clinical work.

## 5. Module mapping

### 5.1 New Patient

**Keep visually and wire to D1**

- Full name, phone, address, emergency contact name/phone.
- Medical conditions, medications, habits, notes, allergies, and alerts.
- Chief complaint, opened date, doctor display, FDI tooth/treatment area, and
  reusable protocol selection.
- Pending stage preview, follow-up scheduling, and optional clinical/payment
  handoff panels.

**Adapt before wiring**

| Staging UI concept | New-platform mapping |
| --- | --- |
| Age | Keep the age input; submit reported `ageYears` at registration. |
| M / F | Map to male / female; expose other and not_recorded. |
| Static doctor name | Query active staff profiles; submit staffId. |
| Language | Exclude unless approved as a canonical patient field. |
| Emergency-contact relation | Exclude unless approved; current schema keeps name and phone only. |
| Allergy text/severity | Add reaction, status, and recorded date. |
| Grade-specific stage lists | Do not copy them; the current schema carries only a mobility-grade capability flag. |
| Direct image upload | Save patient first, then use R2 upload intent/finalisation. |

**First route group**

    GET  /v1/patients?q=&cursor=       patient search and duplicate check
    POST /v1/patient-intakes           patient, safety, complaint, pending plan
    GET  /v1/patients/:patientId/core  post-save confirmation read

The intake command creates pending stages only. It does not finalise clinical
work or create a payment.

### 5.2 Work Entry

**Keep visually and wire to D1**

- Patient and active-complaint selection.
- Selected performing doctor(s).
- Pending-stage checklist for today's work.
- Visit note, odontogram, periodontal readings, canal measurements,
  prescriptions, lab orders, and follow-ups.

**Replace legacy behavior**

| Legacy behavior | New-platform behavior |
| --- | --- |
| One mutable Case or Visit object | Read model assembled from complaint, patient-specific stages, notes, charts, prescriptions, lab, follow-ups, and ledger data. |
| Browser onSaveEncounter callback | Worker clinical-finalisation command. |
| Browser-created charge or balance | Worker creates charges and recalculates due with stage completion. |
| Paid today / discount in clinical save | Separate authorised payment command after the charge exists; role and UI location follow the canonical Clinic Role Access Management policy. |
| Remove completed encounter | Controlled note withdrawal and financial/clinical correction paths. |
| Procedure catalog / fee schedule as clinical source | Do not wire without a canonical contract; patient-specific protocol stages are the supported staged-work source. |

**First route group**

    GET  /v1/patients/:patientId/work-entry
    POST /v1/clinical-work/finalise
    POST /v1/odontogram-entries
    POST /v1/periodontal-chart-entries
    POST /v1/canal-measurement-sessions
    POST /v1/prescriptions
    POST /v1/lab-orders
    POST /v1/follow-ups
    POST /v1/patients/:patientId/payments

The clinical-finalisation command validates patient, complaint, pending stage
IDs, real doctor staff IDs, role, plan versions, and prices; it then finalises
stages and creates their charges atomically.

### 5.3 Patient Record

**Keep visually and wire to D1**

- Searchable patient directory and alert-oriented patient header.
- Profile, notes, treatment-plan, lab, radiograph, prescription, and
  follow-up tabs.
- Treatment progress, Clinical Timeline, current due, and billing history.

**Replace legacy data shapes**

| Staging data/UI | New-platform read model |
| --- | --- |
| PatientDetail age | Reported age in years from the patient record. |
| visits array timeline | Timeline built from completed stages and visit notes, plus charts, canal sessions, prescriptions, labs, follow-ups, media, and optional ledger events. |
| Cached plan progress and balance | Derived from patient-specific stages and patient_account_balances. |
| Direct X-ray or Cloudinary URL | patient_media_assets metadata and a short-lived Worker-authorised view/download URL. |
| Remove patient record | Set status inactive and retain history. |
| Browser-trusted callbacks | Versioned Worker commands and safe response DTOs. |

**First route group**

    GET   /v1/patients?q=&cursor=
    GET   /v1/patients/:patientId
    PATCH /v1/patients/:patientId
    PUT   /v1/patients/:patientId/medical-profile
    POST  /v1/patients/:patientId/allergies
    PATCH /v1/patient-allergies/:allergyId
    POST  /v1/patient-notes
    POST  /v1/media/upload-intents
    POST  /v1/media/:mediaAssetId/finalise
    POST  /v1/media/:mediaAssetId/withdraw
    POST  /v1/media/:mediaAssetId/view
    GET   /v1/patients/:patientId/ledger

The detail route is a role-appropriate read model, not a raw database dump. It
never exposes tenant routing, D1 bindings, or permanent media URLs.

## 6. Delivery order

### P1 — New Patient foundation

1. Create a patient-care Worker feature with controller, service, repository,
   validation, DTOs, idempotency, capability checks, and tenant-isolation tests.
2. Build patient search, duplicate check, registration, profile, medical
   profile, and allergies.
3. Replace New Patient demo state for those fields.
4. Provide a minimal Patient Record confirmation/read page.

**Exit:** A signed-in user can register and find only patients in their own
Clinic D1. No direct Firestore, R2, or Cloudinary access exists.

**Delivered:** patient demographics, medical profile, allergies,
idempotency/audit evidence, and core confirmation reads. Patient phone numbers
are searchable contact details, not a uniqueness rule: family members may
share one number.

### P2 — New Patient treatment plan

1. Open a chief complaint.
2. Select existing Clinic D1 treatment protocols.
3. Copy template stages into patient-specific pending stages.
4. Permit pending-stage edits only, using conflict handling.
5. Wire the New Patient treatment-plan UI and remove legacy case objects.

**Exit:** A saved patient plan does not change if the clinic later edits the
reusable protocol template.

**Delivered:** the New Patient UI loads active doctors, lab suppliers, and
treatment protocols through the Worker. The Worker validates each selected
active template, copies its stages into patient-specific pending rows together
with the complaint, and preserves any pending stage name/price edits. It never
creates a completed stage, charge, payment, receipt, or patient due. The
selected New Patient doctor remains display/context only: the canonical schema
records actual doctor staff IDs only when Work Entry completes a stage.

### Lab-order handoff (delivered with the New Patient slice)

Lab work is a separate clinical command, not part of patient registration or a
supplier invoice. The New Patient UI sends each optional lab row only after the
patient and chief complaint exist. The Worker validates that the complaint
belongs to the active patient and that the selected supplier is an active
Finance supplier of type `lab` or `both`, then snapshots the supplier name on
`lab_orders`.

The staging UI now reads and updates lab orders through:

    GET   /v1/lab-orders
    GET   /v1/patients/:patientId/lab-orders
    POST  /v1/lab-orders
    PATCH /v1/lab-orders/:labOrderId

Status transitions are `sent → received → fitted`; cancellation is retained as
an auditable status and cannot be restored. Every write is idempotent, audited,
and protected by `row_version`. Supplier records, lab bills, and supplier
payments continue to use the Finance supplier/purchase/payment routes; no
separate lab-finance balance is introduced.

### P3 — Work Entry and clinical finalisation

1. Add active-work DTOs for patient, complaint, pending stages, safety alerts,
   and eligible staff doctors.
2. Finalise selected stages, doctors, and note in one Worker transaction.
3. Create charge ledger rows and refresh the due balance.
4. Keep payment as a follow-on reception command.
5. Add chart/perio, canal, prescription, lab, and follow-up subflows one at a
   time.

**Exit:** A retry cannot duplicate a stage charge, and a reception user cannot
write clinical completion.

### P4 — Full Patient Record

1. Replace the legacy directory and PatientDetail object with Worker directory
   and detail DTOs.
2. Build the canonical Clinical Timeline read model.
3. Wire profile, notes, plan progress, ledger, labs, prescriptions, and
   follow-ups.
4. Add R2 media intent/finalisation/view/withdrawal after patient and
   complaint references exist.
5. Convert remove actions to deactivate, withdraw, or correct actions.

**Exit:** Every active patient-record action has a Worker result, safe
unavailable state, or explicit deferment. No clinical/financial action is a
silent no-op.

## 7. Verification for every milestone

- Worker tests: missing auth, tenant isolation, role denial, validation,
  idempotency replay, conflict handling, and transaction rollback.
- Frontend: npm run typecheck, npm run lint, and npm run build:staging.
- Manual staging-flavour check with a provisioned test clinic and cross-tenant
  denial verification.
- Static scan of active feature paths for firebase/firestore, Cloudinary,
  direct browser D1/R2 access, and legacy trusted-command modules.

## 8. Explicit exclusions

- No direct Firestore reads or writes.
- No Cloudinary or public media URLs.
- No browser-created clinical, financial, audit, or tenant records.
- No unapproved D1 schema changes for legacy-only UI fields.
- No hard delete of clinical history, charges, payments, receipts, or patient
  media.
- No broad rewrite of Finance, Staff, authentication, navigation, or the
  working treatment-protocol feature.
