# Sajilo Dental Canonical Cloudflare SaaS Architecture Index

**Status:** canonical target-design index
**Scope:** navigation and document authority for the new Sajilo Dental Cloudflare SaaS. The existing Firebase clinic remains unchanged and is not a migration source or target. The owner-approved production setup shares only Firebase Authentication project `dental-management-system-2092e` while using separate Web App registrations and separate Hosting sites.

## Scope boundary

All new Cloudflare SaaS design and implementation work is limited to the
`Business-It-Partners/dental-saas` repository and newly created, environment-
isolated Cloudflare resources for this SaaS.

Out of scope: the `tiwariabishek44/dental-management-system` repository, the
pre-existing default Firebase Hosting site and legacy Web App, its Firestore
and real clinic data, and its live domain. The shared Firebase project may be
used only through the separately registered Sajilo Dental Web Apps, Hosting
sites, and restricted authentication identities recorded in the production
deployment checklist. This work includes no legacy data migration.

## Canonical rule

The documents in this folder are the only active architecture source for the new SaaS. New design and implementation work must follow them.

Historical Firebase-era documents are not architecture authority and are not
retained in this repository. Operational guidance for this SaaS belongs in
`../operations/`.

## Document map

| Document | Locked responsibility |
| --- | --- |
| [01 Cloudflare SaaS System Architecture](01-cloudflare-saas-system-architecture.md) | Product boundary, Firebase Hosting/Auth, Cloudflare Worker, Control D1, Clinic D1, and R2 topology. |
| [02 Worker API and Authorisation Architecture](02-worker-api-and-authorisation-architecture.md) | Worker-only API boundary, login authorisation, roles, idempotency, and platform/clinic access rules. |
| [03 Control D1 and Tenant Provisioning](03-control-d1-and-tenant-provisioning.md) | Super Admin tenant creation, lifecycle, Clinic D1 bindings, and one-tenant clinic users. |
| [04 R2 Private Storage Architecture](04-r2-private-storage-architecture.md) | Private patient/staff files, Worker-controlled upload/download, metadata lifecycle, and R2 limits. |
| [05 Backup, Recovery, and Retention](05-backup-recovery-and-retention.md) | Backups, restore verification, retention, and controlled tenant recovery. |
| [06 Clinic D1 Foundation Schema](06-clinic-d1-foundation-and-schema.md) | Clinic settings, branches, counters, staff profiles/documents, and reusable treatment-protocol templates. |
| [07 Finance Data Model](07-finance-data-model.md) | Patient billing ledger, patient balance cache, expenses, payroll, products, suppliers, purchases, and supplier payments. |
| [08 Appointment Logbook Data Model](08-appointment-logbook-data-model.md) | Independent reception appointment diary. |
| [09 Patient Care Data Model](09-patient-care-data-model.md) | Patients, chief complaints, patient-specific protocol stages, clinical charts, notes, files, prescriptions, lab orders, follow-ups, and patient-finance links. |
| [10 Calendar Operational Task Data Model](10-calendar-operational-task-data-model.md) | Shared branch-level clinic tasks, completion, reopening, and archival. |
| [11 Clinic Role Access Management](11-clinic-role-access-management.md) | Single implementation authority for Admin, Doctor, and Reception navigation, workspace access, Work Entry payment visibility, and clinic-user administration. |

## Current design boundary

```text
Platform control             -> 01, 02, 03, 05
Private clinic files         -> 04
Clinic reference foundation  -> 06
Finance                      -> 07
Reception logbook            -> 08
Patient care                 -> 09
Clinic operational calendar -> 10
Clinic role access policy    -> 11
```

The immediate next work is implementation: physical D1 schema/queries, Worker endpoints, and the front-end transition for this new architecture. New documents are created only when implementation exposes a real missing decision.
