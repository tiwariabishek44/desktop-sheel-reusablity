# Sajilo Dental R2 Private Storage Architecture

**Status:** canonical target design
**Scope:** private Cloudflare R2 storage for clinic X-rays, images, and PDF files in the new SaaS platform. It does not define backup retention or change an existing clinic deployment.
**Depends on:** [01 Cloudflare SaaS System Architecture](01-cloudflare-saas-system-architecture.md), [02 Worker API and Authorisation Architecture](02-worker-api-and-authorisation-architecture.md), and [03 Control D1 and Tenant Provisioning](03-control-d1-and-tenant-provisioning.md)

## 1. Decision summary

Cloudflare R2 stores private binary files for the clinic application: X-rays, images, and PDFs. It does not expose a public bucket or permanent public URL.

Clinic D1 stores the authoritative file metadata and relationship to clinic records. R2 stores only the binary object and its opaque object key.

```text
Clinic browser
  -> asks Worker for an authorised upload/download action
  -> Worker resolves enabled clinic_user and tenant
  -> Worker validates the file/record relationship
  -> Worker accepts or returns bytes for one approved private R2 object
  -> Worker reads/writes through the tenant-scoped private R2 binding
  -> Worker finalises the D1 media record and audit evidence
```

The UI may expose files to all enabled clinic users in version one, but the UI is not the security control. The Worker always verifies that the user belongs to the same active tenant before it grants file access.

## 2. Storage scope

R2 stores uploaded clinic files in the following supported formats:

- X-ray and other clinical images: JPEG, PNG, and WebP;
- patient and staff documents: PDF;
- generated image previews/thumbnails derived from supported image uploads.

It does not accept executable files, archives, arbitrary office documents, raw database exports, or unknown binary formats through the normal clinic media flow. DICOM/PACS and public patient-share links are not version-one features.

Every file belongs to the tenant that owns it. A file may be attached to a patient and, where applicable, to a clinical visit, treatment case, prescription, consent, or another future Clinic D1 record. A staff document belongs to one `staff_profile`. The detailed clinic schema defines those associations; R2 does not decide them.

## 3. Private object layout

The standard production object key uses opaque IDs and a tenant-first structure:

```text
tenants/<tenant_id>/patients/<patient_id>/files/<media_asset_id>/original
tenants/<tenant_id>/patients/<patient_id>/files/<media_asset_id>/preview
tenants/<tenant_id>/staff/<staff_id>/documents/<staff_document_id>/original
tenants/<tenant_id>/branding/logo/<provisioning_asset_id>/original  service-only during tenant provisioning
tenants/<tenant_id>/pending/<upload_id>
tenants/<tenant_id>/backups/...                         service-only; see backup document
```

The nested layout is chosen instead of placing every file directly under `tenants/<tenant_id>/` because it makes per-patient export, controlled cleanup, restore investigation, and operational support understandable. It does not replace database authorisation.

Object keys must never contain a patient name, phone number, doctor name, email address, original filename, or other human-readable personal data. The `tenant_id`, `patient_id`, and `media_asset_id` are opaque system identifiers.

The displayed filename remains in Clinic D1 metadata. A filename is never used as an R2 security boundary or object key authority.

The clinic logo is supplied by the Super Admin during controlled onboarding. Its temporary Control D1 metadata is limited to the provisioning asset record; when provisioning succeeds, the restricted provisioner writes the verified object key into the tenant's Clinic D1 `clinic_profile`. The bucket remains private and is never publicly listed or directly addressed by browsers. The public patient-intake page may request the linked clinic's logo through a narrow Worker response using that clinic's active intake key; the Worker resolves the tenant, checks the object key's tenant prefix and image MIME type, and streams only that logo. This public brand image response grants no patient-data access and does not expose an R2 key or URL.

## 4. Media metadata and lifecycle

Clinic D1 owns one `patient_media_assets` record for each patient file. Staff employment files are recorded separately by the `staff_documents` table and use the staff object-key layout above. The patient table is defined in [09 Patient Care Data Model](09-patient-care-data-model.md) and includes at least:

| Field | Purpose |
| --- | --- |
| `media_asset_id` | Opaque stable ID used in the R2 object key. |
| `patient_id` and optional `chief_complaint_id` | Identifies the authorised patient and related complaint where known. |
| `asset_type` | Controlled value: `xray`, `image`, or `document`. |
| `display_filename` | Safe user-facing name; not an R2 key. |
| `mime_type`, `byte_size`, `checksum` | File validation and integrity evidence. |
| `object_key`, optional `preview_object_key` | Server-generated private R2 locations. |
| `status` | `pending`, `active`, `withdrawn`, `rejected`, or `cleanup_pending`. |
| `uploaded_by_clinic_user_id` | Login user that initiated the upload; retained as an application-level reference. |
| timestamps and version relation | Upload/finalisation history and replacement lineage. |

`clinic_user_id` is recorded as a stable application ID; it is not a cross-database foreign key because clinic-user access data lives in Control D1.

A file becomes visible in the application only when its metadata record is `active`. An R2 object alone is never treated as an attached patient file.

## 5. Tenant-wide clinic access in version one

The initial product decision is simple: all enabled `clinic_users` in the same active tenant—`admin`, `doctor`, and `reception`—may access the clinic files that the application exposes.

The Worker still enforces all of the following for every file operation:

1. a valid Firebase identity and one enabled `clinic_user`;
2. an active tenant and verified tenant R2 prefix;
3. a server-read `patient_media_assets` or `staff_documents` record in that tenant's Clinic D1;
4. an allowed file status and the requested operation;
5. an exact server-generated object key under that tenant's prefix.

The browser cannot change the tenant prefix, patient ID, media ID, object key, file status, or requested download target. A user from one tenant must never obtain a file from another tenant, even if they know or guess an object key.

Future role-specific file controls can be added without changing object ownership. They are deliberately not required for version one.

## 6. Upload workflow

The first-release implementation proxies the permitted file bytes through an authenticated Worker route. The Worker performs the authorisation and metadata work and then reads or writes exactly one server-selected object through the private R2 binding.

```text
1. Browser sends upload-intent request: patient/record reference, category,
   display filename, declared MIME type, and byte size.
2. Worker resolves clinic_user and tenant, validates the record relationship,
   type, size, and allowed status.
3. Worker creates a pending media/upload record and an opaque upload target
   under the authorised tenant prefix.
4. Worker returns a short-lived upload intent for one authenticated Worker route.
5. Browser uploads to that route with the same Firebase bearer token. The Worker verifies declared size and SHA-256 checksum before writing the server-selected object key through the private R2 binding.
6. Browser calls Worker finalisation with the upload reference.
7. Worker verifies the object exists and its allowed metadata, records checksum
   or ETag evidence where available, attaches the final object key, and marks
   the media asset active.
8. Worker records an audit event. The file is then visible in the application.
```

The route limits method, media identifier, lifecycle state, object key, content type, size, checksum, tenant, and actor. It never gives the browser bucket credentials or lets the browser choose an R2 key. A future direct-upload optimisation may use a scoped signed request only if it preserves the same checks and does not introduce a deployment-time secret dependency without an operational readiness gate.

If direct upload succeeds but finalisation fails, the object remains `pending`/`cleanup_pending` and is not visible as a patient attachment. A controlled reconciliation job either finalises a verified upload or removes the orphaned temporary object after the defined grace period.

## 7. Download and preview workflow

For an active media record, the browser asks the Worker to download or view it. The Worker performs the tenant and record checks, reads the exact server-selected object through the private R2 binding, and streams the bytes with private no-cache headers.

There are no permanent public URLs, public bucket listing, browser R2 credentials, or browser-selected R2 keys. Authenticated Worker streaming is the normal first-release path for both patient media and staff documents.

For supported images, the system keeps the original private object and a smaller private preview/thumbnail. A preview improves patient lists and chairside viewing, but never replaces the original clinical image. Preview generation must retain the original's relationship, tenant scope, and audit history.

## 8. File validation and limits

The first-release limits are:

| File class | Allowed types | Maximum size |
| --- | --- | --- |
| Image / X-ray | JPEG, PNG, WebP | 10 MB |
| PDF / scan | PDF | 25 MB |

The Worker validates the declared type and size before granting an upload intent. At finalisation it verifies stored object metadata and rejects inconsistent uploads. Client-side validation is only a convenience; it is not trusted.

File content inspection, malware scanning, and more specialised imaging formats are future controlled enhancements. They must not weaken the private-tenant boundary or allow unknown formats through the normal upload path.

## 9. Replacement, withdrawal, and deletion

Clinical images and documents must not be silently overwritten.

- A replacement creates a new `patient_media_assets` version and retains a link to the prior file.
- A user may withdraw a file only through a Worker command that records actor, reason, timestamp, and audit evidence.
- A withdrawn file is hidden from ordinary UI views but is not immediately destroyed.
- Physical object deletion happens only through a controlled retention/cleanup process defined by the backup and retention architecture.
- Deleting a patient or staff profile never directly deletes R2 objects without controlled retention and recovery checks.

## 10. Backup boundary

Application media and backup/recovery artefacts remain separate. Backup objects use the `tenants/<tenant_id>/backups/` area and service-only access rules; they are not returned by the clinic media API or listed alongside patient attachments.

The next backup document defines encryption, manifests, retention, restore verification, and the precise separation of backup privileges from normal clinic-user file access.

## 11. Audit and operational safety

The Worker records redacted audit evidence for upload intent, upload finalisation, withdrawal, replacement, download/view of sensitive files, and any cleanup/reconciliation action. Evidence includes tenant, `clinic_user_id`, media ID, action, time, request/correlation ID, and safe outcome details. It excludes passwords, tokens, file bytes, and public URLs.

The R2 bucket stays private. Object-listing permission, backup management, and broad storage administration are restricted platform operations, not clinic-browser capabilities.

## 12. Explicit exclusions

This design does not provide:

- public file buckets or permanent share links;
- external patient portals or WhatsApp/email attachments from R2;
- arbitrary file upload;
- direct client credentials for a bucket or tenant prefix;
- direct R2 access without Worker authorisation;
- automatic destructive deletion of clinical attachments;
- a replacement for the dedicated backup, retention, or restore design.
