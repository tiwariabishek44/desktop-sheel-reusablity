# Sajilo Dental Cloudflare SaaS System Architecture

**Status:** canonical target architecture for the new Sajilo Dental SaaS platform
**Scope:** the future product platform only. This document deliberately does not describe, migrate, or change any existing clinic deployment.
**Authority:** this is the top-level architecture document for the files in this folder. Detailed schema, workflow, API, and operational documents must conform to it.

## 1. Architecture decision

Sajilo Dental is a multi-tenant dental-clinic SaaS platform. Its clinic workspace is statically delivered from Firebase Hosting as the Browser Edition, with retained Next.js / React sources and first-party browser modules. Firebase provides application hosting and user authentication. Cloudflare Workers provide the trusted backend API. Cloudflare D1 holds relational platform and clinic data, and Cloudflare R2 holds private files and recovery artefacts.

```text
Clinic staff browser                    Platform administrator browser
        |                                          |
        v                                          v
Firebase Hosting: web application       Firebase Hosting: Super Admin application
        |                                          |
        +------------- Firebase Auth --------------+
                              |
                              | Firebase ID token
                              v
                 Cloudflare Worker API (one central deployment)
                              |
          +-------------------+-------------------+
          |                                       |
          v                                       v
  Control D1                              Authorised clinic D1
  tenants, memberships,                   one isolated operational database
  roles, subscriptions,                   for each clinic
  provisioning and audit                           |
          |                                       v
          +-------------------------> Private Cloudflare R2
                                      patient files, documents, backups
```

## 2. Platform components and responsibilities

| Component | Responsibility | Must not do |
| --- | --- | --- |
| Browser Edition / retained Next.js frontend | Reception, chairside, clinic-admin, and super-admin user interfaces; sends authenticated API requests. | Decide a tenant, role, database, R2 prefix, amount, or permission as an authority. |
| Firebase Hosting | Delivers the static web applications. | Store application or clinical data. |
| Firebase Authentication | Signs users in and issues identity tokens. | Grant clinic access or decide current clinic role by itself. |
| Cloudflare Worker API | Verifies identity, resolves tenant and membership, authorises every command, validates business rules, writes audit evidence, and accesses D1/R2. | Trust browser-supplied tenant, role, database binding, R2 key, or financial calculation. |
| Control D1 | Holds platform-control metadata: tenants, identities, memberships, roles, subscription/access status, database bindings, provisioning/migration state, platform operations, and audit evidence. | Store patient records, clinical notes, clinic ledger rows, images, or cross-clinic reporting copies. |
| Clinic D1 | Holds one clinic's operational, clinical, scheduling, and financial data using the shared clinic schema. | Serve requests without the Worker authorisation boundary. |
| Private R2 | Holds patient media, documents, export/recovery artefacts, and manifests using tenant-scoped object keys. | Expose public buckets or accept direct unauthorised browser access. |
| Restricted provisioning service / CI | Creates D1 databases, adds generated Worker bindings, applies schema migrations, verifies readiness, and manages recovery operations. | Run inside the ordinary patient-request Worker or expose control-plane credentials to the browser. |

## 3. Non-negotiable trust and tenant boundary

The browser is an untrusted client. A Firebase ID token proves the identity of the signed-in user; it does not by itself grant access to a clinic or to a platform function.

Every protected request follows this path:

```text
1. Browser sends Firebase ID token and API request.
2. Worker verifies the token and obtains firebase_uid.
3. Worker reads the current `clinic_user`, role, tenant status, and access state in Control D1.
4. Worker selects the authorised clinic D1 binding from its server-side allowlist.
5. Worker performs only the allowed command in that clinic database.
6. Worker writes the required audit evidence and, where needed, accesses the authorised R2 prefix.
7. Worker returns a redacted, role-appropriate response.
```

Rules that follow from this boundary:

- One clinic receives one D1 operational database. Database isolation is the primary tenant boundary.
- One `clinic_user` belongs to one clinic tenant. The first release has no clinic switcher and no multi-tenant `clinic_user` membership. A tenant may operate multiple branches inside its Clinic D1 database.
- The Worker, not the browser, resolves the active tenant database and R2 prefix.
- A clinic database does not need `tenant_id` on every business row, because its D1 database is already tenant-scoped. The resolved `tenant_id` remains present in the request, audit, backup, and R2-object context.
- A Super Admin is a control-plane role. It can administer tenant metadata and controlled operations but does not automatically receive clinic patient-data access.
- R2 object prefixes support organisation, not authorisation. The Worker must authorise every upload, download, listing, and delete operation.
- No direct browser read or write is allowed to D1, R2, or a clinic data store.

## 4. Data ownership

### 4.1 Control D1: platform-control data only

Control D1 is the authoritative registry for the platform. It owns:

- tenant identity, lifecycle, subscription, access state, routing, and provisioning state;
- Firebase identities, `clinic_users`, their login roles, and platform-administrator status;
- clinic-D1 binding metadata, schema state, and provisioning state;
- controlled operations, idempotency records, locks, audit events, backup manifests, and scheduled platform jobs.

It must never become a convenient second copy of clinical records or clinic finance data.

### 4.2 Clinic D1: operational clinic data

Every clinic D1 uses the same versioned schema. It owns that clinic's:

- clinic settings, branches, staff profiles, staff documents, payroll evidence, protocols, and templates;
- patients, safety history, appointments, recalls, treatment cases, clinical visits, odontogram history, prescriptions, consent, and lab work;
- patient ledger, payments, balances, clinic expenses, supplier records, and payroll evidence;
- immutable audit/clinical/financial facts and operational records.

Clinical history and financial facts are append-only. A correction is a new linked amendment, reversal, or credit—not a silent overwrite. Money is stored as whole-NPR integer prices and amounts; floating-point values are forbidden.

### 4.3 R2: private binary and recovery data

R2 owns original patient attachments, generated documents, backup/export artefacts, and manifests. Objects use a server-generated tenant prefix such as:

```text
tenants/<tenant_id>/patients/<patient_id>/media/<asset_id>/original
```

The database stores only metadata, object keys, checksums, lifecycle state, and authorised relationships—not public permanent URLs or raw file bytes.

## 5. Dental workflow rules the platform must preserve

The schema and API are driven by clinic workflow:

```text
Patient registration
  -> medical/dental safety history
  -> appointment or walk-in
  -> examination and treatment planning
  -> staged clinical visits and recorded procedures
  -> charges / partial payments / receipts
  -> follow-up, recall, lab, or further treatment
```

The design must preserve these distinctions:

- An appointment is a scheduling record and can exist before a patient is registered.
- A treatment case is a multi-stage plan; a stage completion is not the same record as a clinical visit.
- More than one doctor may participate in a case or visit where clinic workflow requires it.
- Completing treatment can create a charge; receiving money is a separate, auditable payment event.
- Allergies, medication, relevant conditions, and outstanding balance must be visible at the point where the responsible role needs them.
- Front-desk operations must remain fast: patient search by name, phone, or clinic patient number; walk-ins; partial payments; rescheduling; and no-show handling must not require complex multi-step flows.

## 6. Authorisation model

The initial `clinic_users.role` values are `admin`, `doctor`, and `reception`. These are separate from Clinic D1 `staff_profiles`, which record the actual doctors, helpers, receptionists, and other clinic personnel. Permissions are capability-based and enforced inside the Worker. The current clinic-role scope is defined only by [11 Clinic Role Access Management](11-clinic-role-access-management.md).

| Role | Typical permitted scope |
| --- | --- |
| Admin, Doctor, Reception | See [11 Clinic Role Access Management](11-clinic-role-access-management.md); that document is the implementation authority. |
| Super Admin | Tenant lifecycle, memberships, platform operations, support evidence; no routine patient-data access. |

The detailed API contract must define each command's permission, validation rules, idempotency requirement, audit event, and response shape.

## 7. Provisioning and deployment model

There is one source codebase and one central Worker deployment, not one Worker per clinic. Each new clinic receives a D1 database and a generated binding in the Worker deployment configuration.

```text
Create tenant in Control D1 (provisioning)
  -> create clinic D1
  -> apply and verify clinic-schema version
  -> generate and deploy approved Worker binding manifest
  -> create administrator identity and membership
  -> initialise private R2 namespace and backup policy
  -> mark tenant ready, then active
```

Provisioning, binding changes, schema changes, recovery, and backup verification are restricted administrative operations. They must be durable, idempotent where possible, logged, and reconcilable after partial failure.

## 8. Reliability and security baseline

- All API routes are versioned, for example `/v1/patients` and `/v1/clinical-visits`.
- Every material write uses validation, an idempotency key, audit evidence, and an actor/request correlation ID.
- Mutable records use optimistic concurrency where competing edits are normal, especially appointments and active treatment plans.
- All D1 queries are parameterised, and foreign-key integrity is enabled.
- Dates are stored canonically in Gregorian form; presentation uses the clinic timezone and may support Bikram Sambat at the UI/API boundary.
- Sensitive health data is encrypted in transit and uses least-privilege access. Secret tokens, payment credentials, and raw binary content never belong in D1.
- Backups and single-clinic restore verification are platform responsibilities, not optional support work.
- The system must fail safely: a Worker must deny a request when tenant, membership, binding, or access state cannot be authoritatively resolved.

## 9. Explicit exclusions

This architecture does not authorise or define:

- any migration or change to an existing clinic deployment;
- direct customer self-service provisioning in the first release;
- broad Cloudflare account credentials in the public Worker;
- a separate Worker per clinic;
- a shared multi-tenant operational database as a shortcut;
- cross-clinic clinical reporting copied into Control D1;
- direct public R2 buckets;
- unplanned backend platforms such as a VPS, Django, Spring Boot, or PostgreSQL without measured need.

## 10. Required follow-on documents

The next documents in this folder must make this architecture implementable without contradicting it:

1. **Control D1 and tenant provisioning design** — platform tables, lifecycle, bindings, idempotency, and operator workflow.
2. **Clinic D1 data architecture** — the shared clinic schema, immutable facts, money, audit, and indexes.
3. **Clinical workflow architecture** — treatment cases, stages, visits, multi-doctor participation, billing events, prescriptions, and tooth history.
4. **Worker API and authorisation contract** — versioned endpoints, roles, request/response models, validation, and error semantics.
5. **R2 media, document, backup, and restore architecture** — object keys, upload/download authorization, retention, and recovery verification.
6. **Deployment, observability, and security operations** — environments, CI/CD, secrets, alerts, incident response, and release gates.

## 11. Open decisions to resolve before implementation

- The exact canonical clinic-schema table names and relationships must reconcile the foundation-table and clinical-recording designs with the detailed D1 database design.
- Protocol pricing must state whether each stage is per tooth, unit, arch, film, or flat fee.
- Appointment scheduling must model dentist and chair/operatory availability, conflicts, buffers, walk-ins, and rescheduling.
- The product must define which roles may view, create, amend, or sign each clinical and financial record.
- Support and break-glass access needs an explicit, time-bound, fully audited policy before it exists.
- Retention, consent, and privacy obligations must be confirmed for the intended jurisdiction rather than assumed.
