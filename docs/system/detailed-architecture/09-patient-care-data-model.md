# Sajilo Dental Patient Care Data Model

**Status:** canonical target design
**Scope:** patient identity, medical safety, chief-complaint treatment planning, stage completion, charts, files, prescriptions, lab work, follow-ups, and the patient-finance links inside one tenant's Clinic D1 database. It applies only to the new Cloudflare target architecture; it does not migrate or alter the existing Firebase clinic.
**Depends on:** [04 R2 Private Storage Architecture](04-r2-private-storage-architecture.md), [06 Clinic D1 Foundation Schema](06-clinic-d1-foundation-and-schema.md), [07 Finance Data Model](07-finance-data-model.md), and [08 Appointment Logbook Data Model](08-appointment-logbook-data-model.md)

## 1. Decision summary

The patient area is built around a patient, their chief complaint, and the patient-specific treatment protocols selected under that complaint.

```text
patients
├── patient_intakes                         (public demographics pending clinic review)
├── patient_medical_profiles
├── patient_allergies
├── patient_notes
├── chief_complaints
│   └── chief_complaint_treatment_protocols
│       ├── chief_complaint_treatment_protocol_stages
│       │   └── chief_complaint_treatment_protocol_stage_completed_doctors
│       └── canal_measurement_sessions
│           └── canal_measurement_records
├── odontogram_entries
├── periodontal_chart_entries
├── patient_media_assets
├── prescriptions
│   └── prescription_items
├── lab_orders
├── follow_ups
├── patient_ledger_entries                 (defined in 07)
└── patient_account_balances               (defined in 07)
```

There is deliberately **no** `clinical_visits` or `clinical_visit_doctors` table. A completed patient stage records its own done date and doctors. The Clinical Timeline groups completed stages and `patient_notes` with `note_type = visit` by patient, chief complaint, and date.

## 2. Common rules

- Every table below is in a single tenant's isolated Clinic D1, so none carries `tenant_id` or `clinic_id`.
- IDs are opaque text values created by the Worker. Calendar/service dates use canonical `YYYY-MM-DD`; timestamps use UTC ISO-8601 text.
- `*_clinic_user_id` values are audit references to Control D1 login users. They are not staff-profile or Firebase-password fields.
- Actual doctors are `staff_profiles` records. A shared doctor login is never treated as a doctor identity.
- Money is a whole-NPR `INTEGER`. `10000` means Rs 10,000. Floating-point money is forbidden.
- Patient clinical and financial history is never silently destroyed. Retire, correct, or supersede a record while preserving its audit trail.
- `appointments` remains an independent reception logbook. It does not require or create a patient record and is not part of this table set.

## 3. Patient registration and medical safety

### 3.1 `patients`

One row represents one registered clinic patient. The readable patient number is issued atomically from `clinic_counters.patient_number` when this row is created.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_id` | text PK | Yes | Opaque patient identifier. |
| `patient_number` | text unique | Yes | Clinic-readable number, for example `TDC-000123`. |
| `registration_branch_id` | text FK | Yes | Branch that registered the patient. |
| `full_name` | text | Yes | Patient's working/legal display name. |
| `age_years` | integer | No | Reported age in whole years at registration; the patient flow does not collect date of birth. |
| `sex` | text | No | Patient-recorded value: `female`, `male`, `other`, or `not_recorded`. |
| `phone` | text | No | Primary contact number; searchable but not a unique constraint because families may share it. |
| `address` | text | No | Contact address. |
| `emergency_contact_name`, `emergency_contact_relation`, `emergency_contact_phone` | text | No | Emergency contact details. |
| `status` | text | Yes | `active` or `inactive`; inactive preserves history but blocks new operational work. |
| `registered_on` | text | Yes | Patient registration date, `YYYY-MM-DD`. |
| `created_at`, `updated_at` | text | Yes | UTC lifecycle timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id` | text | Yes | Registration and latest-update audit. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

### 3.1.1 `patient_intakes`

Public patient submissions are stored in the linked clinic's Clinic D1 only. The table contains basic demographics and optional emergency-contact details; it deliberately has no medical-history columns. Public submission creates a `pending` row and does not create a `patients` row or allocate a patient number. An authorised clinic user reviews the existing New Patient form and submits medical verification through the authenticated Worker API. The Worker batches official patient creation, medical profile/allergy creation, audit evidence, command receipt, and the pending-to-approved transition. The intake row keeps the submitted values for review history and references the created patient.

The Control D1 stores only the clinic's opaque public-link key and tenant mapping. It stores no submitted patient data. A public request supplies that key, never a tenant ID or D1 binding; the Worker checks active tenant/database/schema metadata and resolves the generated Clinic D1 binding server-side.

### 3.2 `patient_medical_profiles`

One current medical-safety profile per patient. This is concise operational information for the chairside alert area; detailed allergies remain separate rows.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_id` | text PK/FK | Yes | One-to-one patient relationship. |
| `conditions_summary` | text | No | Known systemic conditions and relevant risk summary. |
| `current_medications_summary` | text | No | Current medicines, including blood thinners where known. |
| `habits_summary` | text | No | Relevant habits, such as tobacco use. |
| `medical_notes` | text | No | Other medical-safety context. |
| `verified_on` | text | No | Date the clinic last verified this history with the patient. |
| `verified_by_clinic_user_id` | text | No | Login user who recorded the verification. |
| `updated_at`, `updated_by_clinic_user_id` | text | Yes | Latest update audit. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

### 3.3 `patient_allergies`

One row per allergy, so allergies remain searchable and prominent rather than buried in a free-text medical note.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_allergy_id` | text PK | Yes | Opaque allergy identifier. |
| `patient_id` | text FK | Yes | Patient with the allergy. |
| `allergen` | text | Yes | Example: Penicillin or Latex. |
| `reaction` | text | No | Known reaction. |
| `severity` | text | No | `mild`, `moderate`, `severe`, or `unknown`. |
| `status` | text | Yes | `active` or `resolved`; resolved rows remain historical. |
| `note` | text | No | Bounded clinical context. |
| `recorded_on` | text | Yes | Date documented. |
| `recorded_by_clinic_user_id` | text | Yes | Audit reference. |
| `updated_at`, `updated_by_clinic_user_id`, `row_version` | text/text/integer | Yes | Controlled update evidence. |

### 3.4 `patient_notes`

This is the single note table. It stores both ongoing patient context and date-specific visit notes; it does not point to a nonexistent clinical-visit table.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `patient_note_id` | text PK | Yes | Opaque note identifier. |
| `patient_id` | text FK | Yes | Patient whose note this is. |
| `chief_complaint_id` | text FK | No | Required when `note_type = visit`; optional for a general note. |
| `note_type` | text | Yes | `general` or `visit`. |
| `note_date` | text | Yes | Date the note applies to, `YYYY-MM-DD`. |
| `body` | text | Yes | Note body. |
| `status` | text | Yes | `active` or `withdrawn`; a withdrawn note remains visible in audit history. |
| `created_at`, `created_by_clinic_user_id` | text | Yes | Immutable original-note audit. |
| `withdrawn_at`, `withdrawn_by_clinic_user_id`, `withdrawal_reason` | text | No | Controlled removal evidence. |

For a visit note, the Clinical Timeline finds it with `patient_id + chief_complaint_id + note_date`. It groups the note with completed patient stages on that same date. One patient can have more than one chief complaint on one day without notes being mixed together.

## 4. Chief complaints and patient-specific treatment plans

### 4.1 Naming boundary

```text
treatment_protocols / protocol_stages
  = reusable clinic templates from the foundation schema

chief_complaint_treatment_protocols / ..._stages
  = one patient's copied, editable treatment plan
```

The patient-side names are intentionally explicit. A chief complaint is the patient's problem/episode; it may include several teeth and several selected clinic treatment protocols.

### 4.2 `chief_complaints`

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `chief_complaint_id` | text PK | Yes | Opaque case/complaint identifier. |
| `patient_id` | text FK | Yes | Patient with this treatment episode. |
| `branch_id` | text FK | Yes | Branch responsible for the case. |
| `chief_complaint` | text | Yes | Patient's problem in clinic words, e.g. `Pain in lower molar`. |
| `opened_on` | text | Yes | Start date, `YYYY-MM-DD`. |
| `status` | text | Yes | `open`, `completed`, or `closed`. |
| `outcome_note` | text | No | Result/closure summary when the complaint is completed or closed. |
| `closed_on` | text | No | Closure date. |
| `created_at`, `updated_at` | text | Yes | UTC timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id` | text | Yes | Audit references. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

### 4.3 `chief_complaint_treatment_protocols`

One row means one selected clinic protocol for one tooth or treatment area under one chief complaint. A complaint can therefore include many teeth and many protocols; the same tooth can have more than one selected protocol.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `chief_complaint_treatment_protocol_id` | text PK | Yes | Opaque patient-plan protocol identifier. |
| `chief_complaint_id` | text FK | Yes | Parent chief complaint. |
| `source_protocol_id` | text FK | Yes | Clinic template selected at plan creation. |
| `protocol_name` | text | Yes | Copied protocol name retained for patient-plan history. |
| `tooth_code` | text | No | FDI tooth code, e.g. `14`; empty for a non-tooth-specific protocol. |
| `treatment_area` | text | No | Arch/full-mouth/other area when no single tooth applies. |
| `records_canal_measurements` | integer | Yes | Copied `0`/`1` template capability; enables canal measurement records for this selected patient protocol. |
| `uses_mobility_grade` | integer | Yes | Copied `0`/`1` template capability. |
| `status` | text | Yes | `active`, `completed`, or `cancelled`. |
| `created_at`, `updated_at` | text | Yes | UTC timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id` | text | Yes | Audit references. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

Example: one `chief_complaints` row may have `Tooth 14 + Root Canal + Crown`, `Tooth 16 + Composite Filling`, and `Tooth 22 + Simple Extraction` as three child rows.

### 4.4 `chief_complaint_treatment_protocol_stages`

The Worker copies the selected clinic template's stages into this table. These are patient-specific stages, not the reusable `protocol_stages` template rows. The doctor may add a patient-only stage or change the price while it remains pending.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `chief_complaint_treatment_protocol_stage_id` | text PK | Yes | Opaque patient-stage identifier. |
| `chief_complaint_treatment_protocol_id` | text FK | Yes | Parent selected patient protocol. |
| `source_protocol_stage_id` | text FK | No | Original template stage; empty for a patient-only added stage. |
| `stage_order` | integer | Yes | Display/order within this patient protocol. |
| `stage_name` | text | Yes | Copied or patient-added stage label. |
| `price` | integer | Yes | Patient-specific whole-NPR stage price. |
| `status` | text | Yes | `pending`, `done`, or `cancelled`. |
| `completed_on` | text | No | Done date, `YYYY-MM-DD`; set only when status is `done`. |
| `completed_at` | text | No | UTC timestamp of the completion operation. |
| `created_at`, `updated_at` | text | Yes | UTC timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id` | text | Yes | Audit references. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

Rules:

- A pending stage's `stage_name` and `price` may be changed for this patient only. It never changes the clinic template or another patient's plan.
- When Today Work Done marks a stage done, the Worker locks its price, records `completed_on`, records the completing doctors, and creates exactly one patient-ledger `charge` with the stage name as `for_label` and the locked stage price as `amount`.
- A done stage and its ledger charge are never edited. Finance corrections continue to use the finance reversal/replacement rule.
- DEN-0041 adds an explicit, reason-required maintenance path: pending stages may be renamed/repriced or deleted; done stages may be deleted only. Deleting a stage removes its stage-doctor links and linked charge/correction descendants together. Deleting an assigned patient protocol removes its patient-specific stages and protocol canal records; deleting a case removes the case's doctors, assigned protocols, linked charges, case notes, prescriptions, follow-ups, lab orders, and case-linked media metadata. Each operation snapshots the removed state in immutable `patient_case_maintenance_history` rows that do not become active clinical work or ledger activity. Reusable clinic templates are not changed.
- Patient-level payment ledger events, standalone appointments, unlinked patient-wide charts/general notes, product sales, and records from other cases remain. Periodontal entries with a case link are removed with that case; entries without a case link and the patient-wide odontogram are preserved. A deleted charge does not reverse or remove a patient payment or change clinic cash-account movements; the Worker recalculates the cached patient due from the remaining active ledger.

### 4.5 `chief_complaint_treatment_protocol_stage_completed_doctors`

One row records one real doctor who completed one patient stage. It supports the current multi-doctor checkbox workflow without a comma-separated name field.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `chief_complaint_treatment_protocol_stage_id` | text FK | Yes | Completed patient stage. |
| `staff_id` | text FK | Yes | Completing doctor from `staff_profiles`; application validation requires `staff_type = doctor`. |
| `recorded_at` | text | Yes | UTC timestamp when the completion-doctor link was recorded. |
| `recorded_by_clinic_user_id` | text | Yes | Login-user audit reference. |

Constraint: `(chief_complaint_treatment_protocol_stage_id, staff_id)` is unique.

## 5. Tooth charts and canal measurements

### 5.1 `odontogram_entries`

This is append-only tooth-condition history. A condition such as decay, missing, root-treated, crowned, bridge, implant, or extraction is not itself a treatment protocol.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `odontogram_entry_id` | text PK | Yes | Opaque chart-event identifier. |
| `patient_id` | text FK | Yes | Chart owner. |
| `tooth_code` | text | Yes | FDI tooth code. |
| `surface_code` | text | No | Surface where relevant, such as `M`, `D`, `O`, `B`, or `L`. |
| `condition_code` | text | Yes | Current recorded condition/treatment vocabulary. |
| `recorded_on` | text | Yes | Clinical service date. |
| `note` | text | No | Bounded chart note. |
| `status` | text | Yes | `active` or `superseded`; history is retained. |
| `recorded_at`, `recorded_by_clinic_user_id` | text | Yes | Audit fields. |

The canonical Worker representation stores the clinical slot and value together
in `condition_code` as `slot:value`, with `surface_code` null. The Worker also
reads the earlier D1 split representation (`surface_code = slot`,
`condition_code = value`) so existing chart rows remain visible and unchanged.
Only recognized odontogram slots and values are decoded; rows without enough
information to form a valid mark remain preserved in D1 and are skipped by the
chart reader.

### 5.2 `periodontal_chart_entries`

One row records one periodontal reading at one tooth/site/date. A later reading creates another row rather than overwriting the previous chart.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `periodontal_chart_entry_id` | text PK | Yes | Opaque chart-reading identifier. |
| `patient_id` | text FK | Yes | Patient. |
| `tooth_code` | text | Yes | FDI tooth code. |
| `site_code` | text | Yes | Recorded site, such as buccal or lingual/palatal. |
| `pocket_depth_tenths_mm`, `recession_tenths_mm` | integer | No | Measurements stored in tenths of a millimetre. |
| `bleeding_on_probing`, `mobility_grade` | integer/text | No | Recorded periodontal findings. |
| `recorded_on` | text | Yes | Reading date. |
| `recorded_at`, `recorded_by_clinic_user_id` | text | Yes | Audit fields. |

### 5.3 `canal_measurement_sessions`

Canal measurements are independent from individual stages. They link directly to the selected patient Root Canal protocol when that protocol has `records_canal_measurements = 1`.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `canal_measurement_session_id` | text PK | Yes | Opaque measurement-session identifier. |
| `chief_complaint_treatment_protocol_id` | text FK | Yes | Selected patient Root Canal protocol. |
| `recorded_on` | text | Yes | Measurement date. |
| `recorded_by_staff_id` | text FK | Yes | Doctor who recorded the readings. |
| `obturation_material` | text | No | Material selected for this session. |
| `note` | text | No | Bounded measurement note. |
| `created_at`, `created_by_clinic_user_id` | text | Yes | Audit fields. |

### 5.4 `canal_measurement_records`

One session has one row for each canal, rather than fixed `B`, `L`, or `P` columns. This works for teeth with different canal anatomy.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `canal_measurement_record_id` | text PK | Yes | Opaque canal-reading identifier. |
| `canal_measurement_session_id` | text FK | Yes | Parent measurement session. |
| `canal_label` | text | Yes | Example: `MB`, `ML`, `DB`, `P`, `B`, or `L`. |
| `working_length_tenths_mm` | integer | Yes | Working length, e.g. `235` means 23.5 mm. |
| `file_number` | text | No | Recorded file number. |
| `reference` | text | No | Clinic-selected measurement reference. |
| `created_at` | text | Yes | UTC creation timestamp. |

Constraint: `(canal_measurement_session_id, canal_label)` is unique.

## 6. Patient files, prescriptions, lab work, and follow-ups

### 6.1 `patient_media_assets`

This is one metadata table for patient X-rays, images, and PDFs. The actual bytes are private R2 objects under the patient file path defined in the R2 architecture.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `media_asset_id` | text PK | Yes | Opaque media identifier. |
| `patient_id` | text FK | Yes | Patient owner. |
| `branch_id` | text FK | Yes | Branch attribution. |
| `chief_complaint_id` | text FK | No | Related complaint where known. |
| `asset_type` | text | Yes | `xray`, `image`, or `document`. |
| `captured_on` | text | Yes | Date captured/uploaded for clinical use. |
| `display_filename` | text | Yes | Safe human-readable filename. |
| `mime_type`, `byte_size`, `checksum` | text/integer/text | Yes | Validation and integrity metadata. |
| `object_key` | text | Yes | Worker-generated private original-object R2 key; never a public URL. |
| `preview_object_key` | text | No | Worker-generated private preview/thumbnail key when applicable. |
| `status` | text | Yes | `pending`, `active`, `withdrawn`, `rejected`, or `cleanup_pending`. |
| `uploaded_by_clinic_user_id` | text | Yes | Uploader audit reference. |
| `replaces_media_asset_id` | text FK | No | Prior file replaced by this version; preserves file history. |
| `created_at`, `updated_at`, `row_version` | text/text/integer | Yes | Lifecycle and concurrency fields. |

### 6.2 `prescriptions` and `prescription_items`

`prescriptions` is the issued prescription header; `prescription_items` contains its medicine lines.

| Table | Required fields | Purpose |
| --- | --- | --- |
| `prescriptions` | `prescription_id`, `patient_id`, `chief_complaint_id` nullable, `prescribed_on`, `prescribing_staff_id`, `note`, `status`, audit fields | One patient prescription. |
| `prescription_items` | `prescription_item_id`, `prescription_id`, `medicine_name`, `dose`, `frequency`, `duration`, `instructions` | One medicine/instruction line. |

`prescribing_staff_id` is an actual doctor staff record. The Worker checks active patient allergies before finalising the prescription and shows a warning; it does not make clinical decisions for the doctor.

### 6.3 `lab_orders`

Lab work belongs to the patient and its chief complaint, not to a treatment stage. One complaint can have several lab orders, including a remake, without changing its treatment-stage records.

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `lab_order_id` | text PK | Yes | Opaque lab-order identifier. |
| `patient_id` | text FK | Yes | Patient receiving the lab work. |
| `chief_complaint_id` | text FK | Yes | Chief complaint the lab work belongs to. |
| `supplier_id` | text FK | Yes | Lab supplier from the finance `suppliers` table. |
| `lab_name_snapshot` | text | Yes | Lab name retained for readable historical tracking. |
| `lab_work_name` | text | Yes | Example: E-max Crown or Denture. |
| `tooth_scope` | text | No | Readable tooth/teeth scope, e.g. `14` or `14–16`; it is not a stage relationship. |
| `shade` | text | No | Shade where applicable. |
| `requested_on`, `sent_on`, `received_on`, `fitted_on` | text | No | Lab lifecycle dates. |
| `status` | text | Yes | `sent`, `received`, `fitted`, or `cancelled`. |
| `note` | text | No | Bounded lab instructions/context. |
| `created_at`, `updated_at` | text | Yes | UTC timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id`, `row_version` | text/text/integer | Yes | Audit and concurrency. |

### 6.4 `follow_ups`

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `follow_up_id` | text PK | Yes | Opaque recall identifier. |
| `patient_id` | text FK | Yes | Patient to contact/review. |
| `chief_complaint_id` | text FK | No | Related complaint when applicable. |
| `due_on` | text | Yes | Due date, `YYYY-MM-DD`. |
| `due_time` | text | No | Optional local reminder time. |
| `reason` | text | Yes | Follow-up reason. |
| `requested_by_staff_id` | text FK | No | Actual doctor/staff member requesting the review. |
| `status` | text | Yes | `pending`, `caught`, `missed`, or `cancelled`. |
| `note` | text | No | Bounded follow-up context. |
| `created_at`, `updated_at` | text | Yes | UTC timestamps. |
| `created_by_clinic_user_id`, `updated_by_clinic_user_id`, `row_version` | text/text/integer | Yes | Audit and concurrency. |

Doctor Schedule reads select only each active doctor's current recall rows by
`requested_by_staff_id`. This field records who requested the follow-up; it is
not an assigned-to field. DEN-0028 adds
`INDEX (requested_by_staff_id, due_on, status)` for this read path. No name-based
backfill is used for follow-up requesters.

## 7. Patient billing links

`patient_ledger_entries` and `patient_account_balances` are fully defined in [07 Finance Data Model](07-finance-data-model.md). They remain the only patient money tables.

When a stage becomes done, the Worker performs one transaction:

```text
mark patient-specific stage done
+ store its completing doctor rows
+ create one patient-ledger charge using stage_name and locked price
+ update patient_account_balances
```

Clinical charge ledger rows also store the stable `source_case_id`,
`source_protocol_id`, and `source_stage_id` added by Clinic migration `0024`.
Correction/reversal descendants inherit these links. They let maintenance
remove only charges belonging to the requested stage/protocol/case. Existing
rows are not backfilled or matched by label/date. A done stage without a
matching linked charge ID, or a protocol/case that contains such a stage, is
reported as unavailable for deletion and rejected by the Worker. Product-sale
charges and patient payments have no clinical source link and remain outside
this cascade.

Periodontal chart entries have an optional `chief_complaint_id` link. Case
maintenance removes only the entries carrying the deleted case ID and records
their before-state; unlinked periodontal readings remain. Odontogram entries
are patient-wide and have no case foreign key, so they remain. No case
ownership is inferred from tooth, date, or wording.

## 8. Key queries and explicit exclusions

Two operational read projections are part of the Worker contract; neither is
a new source-of-truth table:

- **Treatment Progress** joins active patients, open complaints,
  patient-specific protocol stages, completing doctors, and the next pending
  follow-up. It returns one row per active complaint that still has incomplete
  treatment work. Patient account balances remain in Finance and are not part
  of this clinical projection.
- **Follow-ups** selects the newest non-cancelled follow-up row per active
  patient by `created_at` (with stable tie-breakers) before applying a requested
  due-date filter. Its summary counts include only `pending` rows; caught or
  missed current rows may still appear in the selected-date list. Patient
  history reads continue to return the full follow-up history.
- **Patient Payments** reads payment history from `patient_ledger_entries` and
  the outstanding queue from `patient_account_balances`, enriched with patient
  identity and active-treatment context. Finance does not maintain a second
  patient-payment store.

These projections are recalculated from the tenant's Clinic D1 records and are
therefore refresh-safe and tenant-isolated.

### Doctor mobile read scope (DEN-0029 and DEN-0030)

Doctor mobile access remains separate from clinic-user patient permissions. The
Worker resolves the current doctor profile, active doctor-clinic link, ready
tenant/schema, and active doctor staff row on each request. Case lists and case
detail require `chief_complaint_case_doctors.staff_id` to match that resolved
staff ID; treatment completion attribution comes from
`chief_complaint_treatment_protocol_stage_completed_doctors.staff_id`.

The patient directory contains active patients with at least one explicitly
assigned case for that staff ID. Multiple assigned cases produce one patient
row. Patient detail performs the same assignment check again. Case notes and
prescriptions are limited to those assigned cases, periodontal chart rows are
read only after patient scope is confirmed, and mobile follow-ups require
`follow_ups.requested_by_staff_id` to match the resolved staff ID. Appointment
names or phone numbers never establish a patient relationship. The doctor
mobile routes do not return patient billing or private imaging object keys,
links, or bytes. No patient-owner column or migration is needed for this
relationship model.

When a doctor is linked to multiple clinics, each clinic's patient directory
remains separate and is loaded only after selecting that clinic chip. Matching
patient names or tenant-local IDs are not combined across Clinic D1 databases.

Useful indexes include:

```text
patients(patient_number)
patients(phone)
chief_complaints(patient_id, status, opened_on)
chief_complaint_treatment_protocols(chief_complaint_id, status)
chief_complaint_treatment_protocol_stages(chief_complaint_treatment_protocol_id, stage_order)
patient_notes(patient_id, chief_complaint_id, note_type, note_date)
patient_media_assets(patient_id, captured_on)
follow_ups(patient_id, due_on, status)
```

This design intentionally excludes `clinical_visits`, `clinical_visit_doctors`, appointment-to-patient links, a separate `patient_xrays` table, and a generic patient transaction table. The Clinical Timeline is a read model built from completed stages, visit notes, chart entries, canal measurements, media records, prescriptions, lab orders, follow-ups, and—where desired—patient ledger rows.
