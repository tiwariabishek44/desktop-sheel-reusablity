# Sajilo Dental Backup, Recovery, and Retention Architecture

**Status:** canonical target design
**Scope:** backup, restore, recovery verification, and retention for the new Sajilo Dental SaaS platform. It does not define or perform any change to an existing clinic deployment.
**Depends on:** [01 Cloudflare SaaS System Architecture](01-cloudflare-saas-system-architecture.md), [03 Control D1 and Tenant Provisioning](03-control-d1-and-tenant-provisioning.md), and [04 R2 Private Storage Architecture](04-r2-private-storage-architecture.md)

## 1. Decision summary

Backups are a platform responsibility, not a clinic-user feature. The platform must restore one affected tenant without changing any other tenant.

The protected recovery units are separate:

```text
Control D1 backup
  -> platform-control data only

Tenant backup
  -> one Clinic D1 database
  -> that tenant's R2 media recovery data
  -> a manifest that proves what was captured
```

Clinic users (`admin`, `doctor`, and `reception`) cannot browse, download, start, alter, or restore backup objects. Only restricted platform recovery operations and authorised Super Admin workflows can do so.

## 2. Backup scope and exclusions

### 2.1 Included data

| Backup unit | Included content |
| --- | --- |
| Control D1 | Tenant metadata, Clinic D1 binding and schema status, `clinic_users`, platform administrators, controlled-operation state, audit evidence, backup manifests, and platform job metadata. |
| One tenant's Clinic D1 | That clinic's operational, clinical, scheduling, financial, staff-profile, branch, configuration, audit, and media-metadata records. |
| One tenant's R2 media recovery set | Verified private copies/recovery artefacts for the tenant's X-rays, images, PDFs, staff documents, previews, and a media manifest. |

### 2.2 Excluded data

Backups must not contain plaintext passwords, password hashes, Firebase tokens, Cloudflare credentials, Worker secrets, browser sessions, permanent public URLs, or uncontrolled debug logs.

Application source code, Worker configuration source, and schema migration source remain in version-controlled delivery systems. They are not substituted by a Clinic D1 backup.

## 3. Backup storage and isolation

Backups are encrypted, private recovery artefacts stored under a service-only tenant backup namespace:

```text
tenants/<tenant_id>/backups/<backup_id>/
  manifest.json
  clinic-d1-export/...
  media-recovery/...
  verification/...
```

This namespace is separate from normal patient-media paths and is never returned by clinic media APIs. A normal `clinic_user` receives no R2 operation that can list, read, write, or delete a backup object.

Every backup has one immutable manifest containing the tenant ID, backup ID, backup kind, timestamps, source schema version, object/file counts, checksums, encryption/format metadata, completion status, and later restore-verification evidence.

A manifest by itself is only an inventory. A successful media backup also needs the verified recovery payload/copy that the manifest describes.

## 4. Backup schedule

| Backup trigger | Required action |
| --- | --- |
| Daily schedule | Create a verified backup for Control D1 and each active tenant's Clinic D1 and media recovery set. |
| Before schema change | Create and verify a fresh backup of each affected tenant before the controlled operation starts. |
| Before restore/recovery action | Capture the current recoverable state of the affected tenant before any replacement or switch, where safely possible. |
| Before cancellation cleanup or destructive retention step | Create/verify the required final retention backup before removing recoverable data. |

Daily backups establish the first-release recovery-point objective: up to 24 hours of ordinary writes may need recovery after a major incident, while a verified pre-change backup shortens that point for planned work. The initial single-tenant operational recovery-time objective is two hours from approved incident recovery start. The 2026-10-12 staging drill measured 33 seconds for the restore/cutover/rollback mechanics and 75 seconds for the complete automated workflow; the two-hour objective deliberately includes diagnosis, approval, clinic communication, and production verification time.

## 5. Retention policy

The initial retention policy is:

| Backup class | Retention |
| --- | --- |
| Daily verified backup | 30 days |
| Verified monthly backup | 12 months |
| Backup required for an active investigation, cancellation, or legal/business hold | Retained until the controlled case is closed under the applicable policy |

Retention is a minimum platform policy. Jurisdiction-specific health-data, tax, employment, or contractual retention requirements must be confirmed before launch and may require a longer tenant policy.

Retention expiry does not directly delete active patient media or live database records. A controlled cleanup operation verifies eligibility, records an audit event, and removes only the approved expired recovery artefact.

Deleting a patient-specific treatment stage, protocol, or case removes the
selected active clinical rows and linked ledger charges through the clinic
Worker; the immutable maintenance snapshot remains in the live Clinic D1 for
audit. Previously captured Clinic D1 and media backups are separate recovery
copies and retain their captured pre-deletion state until their normal retention
period expires or an authorised hold applies. A case-linked live R2 object is
physically removed only after its durable cleanup job succeeds. A failed R2
delete stays pending for retry when the patient's media list is next requested.
These application-level deletions do not claim immediate erasure from backups
or override jurisdiction-specific clinical and financial retention rules.

## 6. Backup operation and verification

Backup work runs as a durable platform operation, never as an ordinary browser request. It has an idempotency key, tenant lock where applicable, ordered steps, status, retry policy, error code, audit evidence, and reconciliation path.

For one tenant, a successful backup must:

1. resolve the tenant's active binding, R2 prefix, and expected schema version from Control D1;
2. capture a consistent Clinic D1 recovery export with source schema version;
3. capture/verify the required R2 media recovery payload and inventory;
4. calculate or record checksums and object/file counts;
5. write the private backup artefacts and immutable manifest;
6. mark the manifest `verified` only after the required validation succeeds;
7. record a redacted platform audit event and update backup status metadata.

If any required step is uncertain, the backup is not considered verified. It is marked failed or reconciliation-required, and the platform must alert the responsible operator.

Patient-media and staff-document object keys are immutable after finalisation. Replacement creates a new object/key and withdrawal is logical; it does not delete the underlying live object. During backup, the operation reads the referenced-media inventory before and after the Clinic D1 export. The backup fails if object key, checksum, or size changes across that window. The manifest records the inventory-stability timestamps, database bookmark, schema version, object checksums, and backup creation time. A required object that is missing, changed, or unverifiable prevents `verified` status.

## 7. Controlled one-tenant restore

A tenant restore is initiated only by an authorised Super Admin through a durable recovery operation. It does not overwrite the active Clinic D1 blindly.

```text
1. Super Admin selects the tenant and verified backup/recovery point.
2. Platform records reason, actor, request ID, and recovery lock.
3. Tenant is placed in recovery_required; normal clinic writes are denied.
4. Platform captures a fresh current-state backup where safely possible.
5. Restricted recovery service restores Clinic D1 into a controlled replacement/recovery database.
6. It restores and verifies the tenant's required R2 media recovery set.
7. It verifies schema version, checksums, counts, sample record/file access, and manifest integrity.
8. A controlled platform operation switches only that tenant to the verified recovery binding.
9. Platform records the switch, outcome, and verification evidence.
10. Tenant returns to active only after the recovery is explicitly verified.
```

The restoration of one tenant must never alter another tenant's Clinic D1, R2 prefix, binding, users, or backup artefacts. A failed or uncertain restore remains `recovery_required` until reconciled; it must not silently return to normal operation.

## 8. Restore testing

Backups are not trusted merely because a scheduled job completed. The platform performs and records a controlled restore test for at least one non-production or pilot tenant at least monthly.

The test verifies:

- Clinic D1 can be reconstructed at the expected schema version;
- record counts and checksums agree with the backup manifest;
- selected patient-media objects and previews can be retrieved only through authorised recovery context;
- the recovered tenant is isolated from other tenant data;
- the documented recovery steps and expected recovery time are realistic.

Failed restore tests create a platform incident/reconciliation task. They do not count as successful backup evidence.

## 9. Suspension, cancellation, and deletion

Suspension denies clinic access but preserves live data and recoverable backups.

For cancellation:

```text
cancelled request
  -> deny clinic access
  -> preserve data for required retention period
  -> allow controlled export/recovery where policy permits
  -> complete retention/audit checks
  -> perform approved, auditable deletion only after eligibility is confirmed
```

No automatic cancellation job may immediately destroy a tenant's Clinic D1 or R2 media. Physical deletion is a separate controlled retention operation with its own reason, approval, audit evidence, and reconciliation handling.

## 10. Access, audit, and safety rules

- Backup and restore use restricted platform credentials; the ordinary public Worker has no broad storage or control-plane credential.
- Super Admin authorisation requires a valid Firebase identity and an enabled Control D1 platform-administrator record.
- Every backup, verification, restore, binding switch, cancellation/export, and retention deletion records actor, tenant, action, time, request/correlation ID, reason where applicable, and safe outcome metadata.
- Audit events and manifests exclude raw patient data, file bytes, passwords, tokens, and secrets.
- A tenant with uncertain restore, binding, or backup-reconciliation state is placed in `recovery_required`; normal writes are denied until reconciliation is complete.
- Backups are never used as an ordinary report/export feature or exposed through clinic-user APIs.

### Operator health view

An enabled platform administrator may read the metadata-only
`GET /v1/platform/backup-health` view. It reports active-tenant and Control D1
freshness, latest attempt and success, verification state, media/table counts,
recovery-drill evidence, and required action. The view uses the same 36-hour
stale and 90-minute overlong-running thresholds as the scheduled health check.
It provides no command to start, inspect, download, restore, or delete a
backup, and excludes object keys, exports, checksums, provider errors,
credentials, patient/clinical/financial data, and backup contents.

## 11. Explicit exclusions and next work

This document does not set jurisdiction-specific legal retention periods, promise zero data loss, or authorise destructive deletion. Those items require business/legal confirmation and controlled implementation.

The next architecture phase is the Clinic D1 database and workflow design: branches, staff profiles, patients, appointments, clinical visits, treatment cases, billing, payments, and audit facts. Those designs must preserve the backup/recovery boundaries defined here.
