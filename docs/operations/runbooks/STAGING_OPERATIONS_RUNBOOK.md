# DentMitra staging pilot operations runbook

This runbook applies to `cloudfare-staging` only. It is the technical launch
gate for the first five clinics; it does not authorise a production release.

## Before a clinic is invited

1. Confirm the staging Worker health endpoint returns `status: ok`.
2. Confirm the latest Worker and frontend deployment workflows succeeded for
   the intended commit.
3. Confirm Control D1 migrations are current and that the tenant's Clinic D1
   schema status is `verified`.
4. Run the controlled tenant provisioner once per clinic. Provisioning is
   globally serialized because each run redeploys the full Worker binding
   manifest.
5. Sign in as the clinic administrator and verify a fresh patient, appointment,
   case, treatment record, finance entry, lab record, and X-ray upload intent.
6. Record only safe identifiers (tenant UUID, deployment SHA, timestamp,
   outcome) in the pilot incident log. Do not copy patient data or credentials.

## Daily backup and recovery evidence

After its dedicated staging destination and credentials pass Work Package 2
validation, the `Back up staging clinic tenants` workflow is scheduled for
00:00 Nepal time and creates one encrypted, verified recovery set for every
active tenant. It stores the D1 export and active tenant media as AES-256-GCM
artefacts in the dedicated private backup bucket and writes its manifest last.

The workflow requires four separate secret boundaries: the dedicated
`BACKUP_D1_API_TOKEN`, `BACKUP_ENCRYPTION_KEY_BASE64`, a source R2 S3 credential
with read-only access to the live staging bucket, and a destination R2 S3
credential with read/write access only to the staging backup bucket. It must
not reuse Worker deployment or tenant-provisioning credentials. The preflight
must prove destination read/write and cleanup, source read, source write denial,
and destination denial against the live source bucket before a backup starts.

- A workflow success alone is not enough: Control D1 must show the manifest as
  `verified` or `recovery_tested`.
- Run the workflow manually with one synthetic tenant and `recovery_drill=true`
  at least monthly. The drill restores only to a disposable D1 clone, compares
  every table count, and deletes that clone after verification.
- Never restore directly over a live clinic during a drill.
- A failed backup or drill blocks a new clinic invite until it is investigated.

## Incident handling

1. Record the time, tenant UUID, affected route/workflow, deployment SHA, and
   safe error code in the incident log.
2. If data integrity or tenant isolation is uncertain, set the affected tenant
   to `recovery_required` through the controlled platform path and stop normal
   writes for that tenant. Do not alter another tenant.
3. Capture a new verified backup where the tenant database remains readable.
4. Use a verified backup/recovery point to restore into a replacement database,
   verify schema, table counts, media checksums, and authorised access, then
   switch only that tenant's binding under a recorded recovery operation.
5. Document the outcome and keep the tenant in recovery state until the
   verification evidence is complete.

## Pilot incident-log template

```text
Incident ID:
Opened at (UTC):
Tenant UUID:
Reported workflow/route:
Deployment SHA:
Safe error code or symptom:
Patient data exposed in this log: no
Containment action:
Backup/manifest ID checked:
Recovery drill/reference checked:
Resolution and verifier:
Closed at (UTC):
```

## No-go conditions

- Failed Worker/frontend deployment, migration, backup, or recovery drill.
- A clinic can access another clinic's data or media.
- A tenant has an unverified schema/binding or `recovery_required` state.
- A required end-to-end workflow cannot create and read back its own record.
