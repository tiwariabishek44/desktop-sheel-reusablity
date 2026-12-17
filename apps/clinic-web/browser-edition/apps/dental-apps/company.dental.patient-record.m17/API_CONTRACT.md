# Patient Record M17 — pinned clinic API, role and media contract

Reference: `dental-saas/production` @ `f44d3e30ca6f79cba61e32601c53d58826500201`. Platform: `electron/sdk/clinicRoutes.ts`, `docs/CLINIC_JSON_API_CONTRACT.md`, `docs/CLINIC_MEDIA_API_CONTRACT.md`, `docs/CLINIC_MEDIA_UPLOAD_CONTRACT.md` at Dental OS base `327ae15db757d4dc2f8eef83894e825084bb6722`.

## Identity, authority and request envelope

- Family: `clinic.app.patient-record`; app metadata requires `patient_record.access`.
- The host owns Firebase credentials, tenant, session generation, endpoint, signed API/media grants and network transfer. Calls are made only through `ClinicClient.read/command` or the explicit media SDK operation. Server derives actual clinic and clinical permissions again.
- The approved clinic JSON broker restricts patient directory query to `q` (120 chars), `cursor` (512), `limit` (1–100), `cohort` (all/new/regular), and valid `monthStart`/`monthEnd` (AD ISO dates). Typed searches ignore saved month/cohort filters, as in the SaaS source.
- JSON body is limited by the host to 12,000 characters and 12,000 UTF-8 bytes; envelopes 16 KiB; responses 256 KiB. Do not introduce arbitrary fetch, read URLs, signed-URL handling, or app-selected route permissions.
- Commands use `ClinicCommand`: one immutable JSON payload and generated operation key, with explicit original-key replay after an unknown outcome. Concurrent writes are not allowed. Optimistic patient/medical-profile, case, ledger, prescription and lab row versions remain in payloads; 409 requires fresh record review.
- Session switch invalidates app references and prevents presenting an old session's responses. Dirty/modal/unknown in-flight work reports through Dental OS lifecycle. No persisted offline writes.

## Documented business routes

| Intent | Broker route | Methods | Additional role capability |
| --- | --- | --- | --- |
| Patient search/cohorts | `/v1/patients` | GET | Patient Record app access |
| Next record ID | `/v1/patient-intakes/context` | GET | Patient Record app access |
| Register patient | `/v1/patient-intakes` | POST | Patient Record app access |
| Pending patient submissions | `/v1/patient-intakes/pending`, `/v1/patient-intakes/pending/:id` | GET | `patient_record.access` |
| Approve pending intake and create patient | `/v1/patient-intakes/pending/:id/approve` | POST | `patient_record.access` |
| Patient profile + row versions | `/v1/patients/:id/core`, `/v1/patients/:id/profile` | GET, PUT | Patient Record app access |
| Chief complaints and cases | `/v1/patients/:id/complaints`, `/v1/patients/:id/cases` | POST | `work_entry.access` |
| Treatment and clinical timeline | `/v1/patients/:id/treatment-plans`, `/v1/patients/:id/timeline` | GET | Patient Record app access |
| Notes and clinical withdrawal | `/v1/patients/:id/notes`, `/v1/patient-notes`, `/v1/patient-notes/:id/withdraw` | GET, POST | Patient Record app access |
| Prescriptions, corrections, withdrawal | `/v1/patients/:id/prescriptions`, `/v1/prescriptions`, `/v1/prescriptions/:id/correct`, `/v1/prescriptions/:id/withdraw` | GET, POST | Patient Record app access |
| Existing follow-up history | `/v1/patients/:id/follow-ups` | GET | Patient Record app access |
| Schedule follow-up | `/v1/follow-ups` | POST | Patient Record app access |
| Billing ledger | `/v1/patients/:id/ledger` | GET | `patient_billing_ledger.read` |
| Patient product-sale history | `/v1/patients/:id/product-sales` | GET | `patient_billing_ledger.read` |
| Correct/reverse ledger item | `/v1/patient-ledger/:id/correct`, `/v1/patient-ledger/:id/reverse` | POST | `finance.manage` |
| Odontogram/periodontal chart | `/v1/patients/:id/odontogram`, `/v1/patients/:id/periodontal-chart` | GET, PUT | `work_entry.access` |
| Canal measurements | `/v1/patients/:id/canal-measurements` | GET, POST | `work_entry.access` |
| Patient lab orders | `/v1/patients/:id/lab-orders` | GET | Patient Record app access |
| Lab request | `/v1/lab-requests` | POST | `lab_requests.create` |
| Lab order status | `/v1/lab-orders/:id` | PATCH | `lab_tracker.access` |
| Case status | `/v1/chief-complaints/:id/status` | POST | `work_entry.access` |
| Edit a pending stage | `/v1/chief-complaints/:caseId/treatment-protocols/:protocolId/stages/:stageId` | PATCH | `work_entry.access` |
| Delete a stage, assigned protocol, or case | `/v1/chief-complaints/:caseId/treatment-protocols/:protocolId/stages/:stageId/delete`; `/v1/chief-complaints/:caseId/treatment-protocols/:protocolId/delete`; `/v1/chief-complaints/:caseId/delete` | POST | `work_entry.access` |
| X-ray asset metadata | `/v1/patients/:id/media` | GET | Patient Record app access |
| Private X-ray bytes | `clinic.media.read` with `{kind:"patient_media",recordId,assetId}` | SDK | Signed media-read grant, active same-clinic asset |
| X-ray create/replacement | `clinic.media.upload` begin/chunk/commit/cancel | SDK | Signed upload grant, patient-record family, `patient_record.access` |

The treatment-plan response includes `canDelete` for each stage, assigned
protocol, and case. A completed stage, protocol, or case whose completed stage
does not have its source ledger IDs is unavailable for deletion. New clinical
charges write those IDs; existing ledger rows are not matched or backfilled.
The Worker enforces this rule even when a client bypasses the disabled UI.

The clinic-scoped public form uses unauthenticated `POST /v1/public/patient-intakes/context` and `POST /v1/public/patient-intakes`. Requests resolve an opaque public key through Control D1, verify the active tenant's database binding and schema, and then write only a pending intake row to that Clinic D1. The public route cannot create an official patient or supply a tenant ID. `POST /v1/clinic/patient-intake-link` returns the resolved clinic's stable public key for the QR Code app and requires `patient_record.access`.

Pending list, detail, approval, and QR-link routes use the existing `patient_record.access` capability granted to Admin, Doctor, and Reception. Approval is a command with an idempotency key; the Worker creates the official patient, assigns the patient number, persists medical verification and allergies, and marks the tenant-local intake approved in the same Clinic D1 batch. Emergency-contact relation is included in the patient registration and profile payloads.

Patient receipts are recorded in the Finance app; Patient Record reads the billing ledger and retains its correction/reversal actions. The app does not receive a payment-collection route grant. Ledger corrections and reversals use the existing commands, include the current row version and a reason, and are recorded as auditable changes; the Worker remains the authorization authority.

## X-ray byte rules

- Domain MIME: JPEG, PNG and WebP; patient images 1–10 MiB. Capture date must be real ISO AD. Metadata includes `xrayType` (IOPA/OPG/CBCT/Intraoral photo), tooth code and optional clinical note.
- `begin` allocates a transient transfer only; `chunk` submits at most 8 KiB of base64 data; `commit` finalizes with the original stable key. Never send upload intent URLs or secrets to this app.
- `clinic.media.read` performs fresh host metadata/identity/size/hash validation and returns bounded verified bytes. Browser blob URLs are temporary and revoked on close/unmount. No user-owned binary fetch or external viewer.
- A replacement routes through host-owned `replacement:{assetId,reason}`, preserving the original clinical asset until successful finalization.
- No file withdrawal, retention, deletion, native export/print or new host file system functionality is implemented by this app.

## UI source and platform limits

The Patient Record screens remain the pinned SaaS components and styles, not a Dental OS redesign. The app renders `PatientRecordView`, `CaseEntryView`, `PatientDrawer` and the source detail tabs from the production revision. Its outer layout follows the same `clinicApp` → `clinicWorkspaceCanvas` → `clinicCareWorkspace` structure. A file-by-file comparison found 116 of 128 vendored files byte-identical; the seven adapter files and six local UI paths are listed in `SOURCE_IMPORT.json`. The adapter loads section data on demand, cancels obsolete reads, and shows loading/error feedback for X-ray, lab, and periodontal data without replacing the source workflows.

The adapter maps the existing Dental OS SDK routes and capabilities to the source component callbacks. The Worker remains the business authority and may reject a write based on its current clinic role or record version.

DEN-0041 maintenance commands run under `work_entry.access` and use idempotency
keys. Pending patient-specific stages can have their name and price edited or
their row deleted without a reason prompt or maintenance-history entry. A
completed stage can only be deleted; it requires a reason, a linked charge ID,
and keeps an immutable before-state snapshot. Deleting a completed stage removes
its linked active charge and stage-doctor attribution. Deleting a case-assigned
protocol removes its stages, charges, completed-doctor links, and protocol
canal records. Deleting a chief-complaint case also removes its case doctors,
case notes, prescriptions and items, follow-ups and contact events, lab orders,
case-linked periodontal entries, and case-linked media metadata; the private
media objects are removed through a durable cleanup queue. Protocol and case
deletions also keep immutable before-state snapshots. Patient payments,
standalone appointments, unlinked patient-wide chart entries and general notes,
product sales, unrelated cases, and reusable clinic protocol templates remain.
The Worker recomputes the patient balance after removing linked charges. A case
deletion's media cleanup is retried when patient media is next listed if R2 is
temporarily unavailable; there is no user-facing media-delete route.

The Dental OS media SDK exposes patient-image read and upload, but not image withdrawal or deletion, so the app does not expose the SaaS-only withdrawal action. The source's legacy `TimelineByCase` / `VisitDay` amendment and removal callbacks are not part of the active Patient Record route, and the pinned API has no corresponding write route. The app does not add unsupported native print/export or app-to-app navigation. These are platform/API boundaries; they do not justify changing the source screens or inventing replacement UI.
