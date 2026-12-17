# Patient and Appointment Workflow

## Patient path

1. A patient may submit basic demographics through their clinic's public form link or QR code. The public form collects full name and age, plus optional phone, sex, address, and emergency-contact details. It does not collect medical history or create a patient record.
2. The Worker resolves the opaque clinic link to one active tenant and stores the submission only in that tenant's Clinic D1 as pending intake.
3. An authorised clinic user opens Pending Patients in Patient Record, reviews the prefilled New Patient form, verifies demographics, and records medical history.
4. Saving the reviewed form creates the official patient and medical-safety profile in that clinic's Clinic D1. The Worker assigns the patient number and atomically marks the pending intake approved with the new patient ID.
5. Patient Record becomes the longitudinal workspace for profile, cases, treatment plan, notes, prescriptions, media/X-rays, follow-ups, labs, and billing views.
6. Corrections use explicit audited commands where implemented; they are not silent history rewrites.

## Appointment path

Appointments are an operational logbook and remain distinct from treatment completion and billing. Users can navigate by date/doctor/view and select an appointment. An appointment may lead staff to the related patient workflow, but it is not the clinical source of truth.

The appointment workspace also exposes a tenant/branch-scoped summary for the clinic-provided current date: booked today, booked during the remainder of the Sunday-to-Saturday week, booked after that week, and future cancelled appointments. The summary is operational context and does not replace the date-specific appointment list.

Follow-ups are also separate operational records. Contact attempts and follow-up state must not be inferred solely from appointments.

## Boundaries

- Patient data belongs to the resolved Clinic D1.
- The URL may carry stable identifiers and filters, but not clinical drafts or credentials.
- Completing clinical work belongs to Work Entry/treatment progress, not an appointment status toggle.
- Payment facts belong to the billing/finance ledger, not the appointment record.

Detailed models: `docs/system/detailed-architecture/08-appointment-logbook-data-model.md` and `docs/system/detailed-architecture/09-patient-care-data-model.md`.
