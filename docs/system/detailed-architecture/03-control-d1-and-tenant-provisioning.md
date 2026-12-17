# Sajilo Dental Control D1 and Tenant Provisioning Architecture

**Status:** canonical target design
**Scope:** platform-control data, tenant lifecycle, clinic login users, D1 bindings, and controlled tenant provisioning. It does not define clinic operational records or change an existing clinic deployment.
**Depends on:** [01 Cloudflare SaaS System Architecture](01-cloudflare-saas-system-architecture.md) and [02 Worker API and Authorisation Architecture](02-worker-api-and-authorisation-architecture.md)

## 1. Decision summary

Control D1 is the small trusted platform registry for Sajilo Dental. It answers four questions for the Worker:

```text
Who is signed in?
Which one tenant does that clinic_user belong to?
Is that tenant and clinic_user allowed to act now?
Which server-allowlisted Clinic D1 binding and private R2 prefix may be used?
```

Control D1 contains no patient record, clinical note, appointment, treatment plan, clinic ledger row, salary record, or patient file. Those belong only to the isolated Clinic D1 and private R2 namespace of the authorised tenant.

## 2. Tenant and branch model

A **tenant** is one independent clinic business/customer. Each tenant receives one isolated operational Clinic D1 database and one private R2 namespace.

The tenant may operate one or more physical branches. Branches are operational clinic records inside that tenant's Clinic D1, not separate tenants and not separate D1 databases. Provisioning creates a default main branch. Later clinic design will define branch-specific chairs, schedules, staff assignments, visits, and financial attribution.

### Clinic D1 resource naming

Each generated Clinic D1 uses a readable, environment-scoped resource name.
Production uses:

```text
sajilo-dental-clinic-prod-<first-clinic-name-word>-<first-12-tenant-id-characters>
```

Staging retains its existing `stg-...` convention. For example, a production
Sagarmatha Dental Clinic may become
`sajilo-dental-clinic-prod-sagarmatha-186a99489ee0`.
The readable name is for Cloudflare dashboard operations only. The immutable Cloudflare D1 database ID and full tenant UUID remain the authoritative machine identities, and the generated Worker binding remains UUID-derived.

```text
Sajilo Dental platform
  -> tenant: Tiwari Dental Clinic
       -> one Clinic D1 database
       -> one private R2 prefix
       -> Main Branch
       -> future additional branches
```

A login user can access only one tenant, but may use permitted branches within that same tenant when branch-level rules are introduced.

## 3. Login users and staff profiles are separate

`clinic_users` are login/access accounts. `staff_profiles` are the clinic's records of actual people. They are intentionally separate and have no required direct link.

| Record | Stored in | Purpose |
| --- | --- | --- |
| `clinic_users` | Control D1 | Username, Firebase identity mapping, login role, tenant access status, and account lifecycle. |
| `staff_profiles` | Clinic D1 | Doctors, helpers, receptionists, and other clinic personnel; their employment, title, salary, documents, and clinical staff type. |

The clinic owner creates and manages login users. The owner separately creates and manages staff profiles.

The initial `clinic_users` roles are:

| Role | Intended device/workflow |
| --- | --- |
| `admin` | Owner/admin's controlled login; all clinic functions. |
| `doctor` | Shared chairside login on the clinical device. |
| `reception` | Shared reception-desk login. |

When a doctor-role `clinic_user` records clinical work, the clinical form selects one or more doctor `staff_profiles`. The final clinical record retains both the `clinic_user_id` that recorded the work and the selected doctor staff-profile ID(s). The Worker enforces permissions from the login user; clinical attribution comes from the selected staff profile.

## 4. Clinic-user identity and credential rules

Each `clinic_user` has:

- an opaque `clinic_user_id`;
- one `tenant_id`;
- a globally unique, normalised `username` field used as the clinic login email;
- one Firebase `firebase_uid` identity mapping;
- one role: `admin`, `doctor`, or `reception`;
- status: `enabled` or `disabled`;
- timestamps, creator/updater IDs, and a version for controlled changes.

The system does not retain plaintext passwords, password hashes, Firebase tokens, or recovery secrets in Control D1. The operator-supplied first-admin password is encrypted immediately by the Worker into a short-lived bootstrap record, is never returned by an API, and is deleted as soon as the restricted provisioner creates the Firebase identity. Firebase Authentication is the only durable credential store. A clinic owner may reset a clinic user's password through a restricted Worker-controlled identity operation; it never reads or stores the old password.

Because the user signs in before a tenant is resolved and there is no clinic selector, the `username` field is globally unique across DentMitra. For the first clinic admin, it holds the canonical email-style login ID in the form `clinic-name@sphirontech.com`; the Super Admin UI calls this **Login email**. Firebase Authentication uses that same identity, while the Worker still derives tenant authorisation only from the server-side Firebase UID mapping.

Constraints:

- one enabled `clinic_user` maps to one Firebase UID;
- one Firebase UID maps to one `clinic_user` and one tenant;
- no `clinic_user` has memberships in multiple tenants;
- disabled users cannot receive a new Worker actor context;
- usernames use a constrained normalised format and must never expose patient or staff data.

## 5. Control D1 responsibility and record groups

| Group | Purpose |
| --- | --- |
| `tenants` | Tenant identity, platform business contact, lifecycle, access state, R2 prefix, and a required structured Nepal `district_key` for future directory filtering and analysis. The optional local address remains free text; historical test records are explicitly `unspecified`. Daily clinic settings such as timezone and currency belong to Clinic D1. |
| `tenant_databases` | Server-only Clinic D1 resource metadata, generated binding name, binding manifest version, state, and schema version. |
| `tenant_schema_status` | Expected/observed Clinic D1 schema version and safe migration/reconciliation status. |
| `clinic_public_patient_intake_links` | Opaque public-form key, active/disabled state, and owning tenant ID. It contains no patient submission data. |
| `clinic_users` | Clinic login accounts, Firebase UID mapping, global login email (`username` field), role, tenant, and enabled/disabled state. |
| `tenant_provisioning_assets` | Short-lived onboarding metadata for the supplied clinic logo: private R2 object key, safe file metadata, checksum, and provisioning status. It is not a copy of the permanent Clinic D1 clinic profile. |
| `initial_login_handoffs` | Short-lived AES-GCM ciphertext for the operator-supplied first-admin password. It is bound to the tenant, expires after 24 hours, and is deleted immediately after Firebase identity creation. No API can read it back. |
| `platform_administrators` | Explicit enabled Super Admin identities; separate from every clinic user. |
| `platform_operations` and operation steps | Durable provisioning, binding, backup, restore, and controlled lifecycle work. |
| locks and idempotency records | Prevent conflicting tenant operations and make retries safe. |
| platform audit events | Append-only redacted evidence of Super Admin and system actions. |
| backup manifests and platform jobs | Evidence and controlled scheduling metadata; never backup payloads themselves. |

Control D1 may store limited clinic business contact information needed to administer the tenant. It must never duplicate Clinic D1 clinical, HR/staff-profile, or finance records for convenience.

## 6. Tenant lifecycle

| State | Meaning | Clinic API access |
| --- | --- | --- |
| `draft` | Super Admin has created tenant metadata; provisioning has not begun. | Denied |
| `provisioning` | Controlled setup is in progress. | Denied |
| `active` | Every required readiness check passed. | Allowed for enabled clinic users |
| `suspended` | Super Admin deliberately stops clinic access while retaining data. | Denied |
| `cancelled` | Tenant is no longer operational; retention/export handling applies. | Denied |
| `failed` | A provisioning or controlled operation failed before safe completion. | Denied |
| `recovery_required` | A partial or uncertain operation requires operator reconciliation. | Denied except controlled recovery work |

Only an enabled Super Admin may create, provision, suspend, reactivate, or cancel a tenant. Every transition requires a reason where applicable, an idempotency key, and an append-only platform audit event.

## 7. Controlled tenant provisioning

Tenant creation is forever a Super Admin-controlled operation; there is no customer self-service provisioning.

```text
1. Super Admin supplies clinic contact details, the clinic logo, the first admin's `@sphirontech.com` login email, and a confirmed password; the Worker encrypts the password immediately, creates the tenant in draft state, and stores the private logo object under the tenant R2 prefix.
2. Super Admin creates the initial admin clinic-user request.
3. A durable provisioning operation obtains a tenant lock and marks the tenant provisioning.
4. Restricted CI/control-plane service creates the Clinic D1 database.
5. It applies the approved Clinic D1 schema and verifies the expected version.
6. It creates the generated Worker binding, updates the central Worker binding manifest, and deploys the same central Worker.
7. It creates the tenant's private R2 prefix and backup policy.
8. It decrypts the short-lived bootstrap credential inside the restricted provisioner, creates/enables the Firebase identity and admin clinic-user mapping, then deletes the bootstrap record.
9. It writes the verified logo object key into the Clinic D1 clinic profile, then marks the onboarding asset as seeded.
10. It seeds the Clinic D1 default main branch and required non-secret clinic settings.
11. It verifies tenant status, active binding, schema, R2 configuration, backup policy, and owner-user access.
12. It marks the tenant active and completes the platform audit record.
```

The public request Worker never receives broad Cloudflare account credentials that could create arbitrary D1 databases, bindings, or R2 resources. It may hold only a narrowly scoped GitHub Actions-dispatch token to start the dedicated `provision-tenant` workflow for an already queued tenant. The Cloudflare D1/Worker-management token and Firebase Admin credential belong only to the restricted provisioning/CI process. The shared AES-GCM key exists only as a protected Worker secret and protected CI secret so the Worker can encrypt and the provisioner can decrypt the short-lived bootstrap credential.

The first-admin password is chosen and confirmed by the authorised Super Admin before tenant creation. It must never be returned by the API or stored in `clinic_users`, tenant records, idempotency records, normal audit events, browser storage, or logs. Its only pre-Firebase representation is the time-bounded AES-GCM ciphertext described above.

## 8. Binding and schema controls

The central Worker deployment contains only generated, server-side D1 bindings. A browser cannot provide a D1 database ID or binding name. At request time, the Worker cross-checks the tenant's active Control D1 database record against its generated allowlist before accessing Clinic D1.

All active tenants run the same approved Clinic D1 schema version. Control D1 records expected and observed versions per tenant. If a tenant has no verified active binding or is on an invalid schema state, the Worker denies ordinary clinic traffic safely rather than guessing or falling back to another database.

Schema upgrades, binding changes, restore, and reconciliation are platform operations with locks, ordered steps, idempotency, status, audit evidence, and manual-recovery handling for partial failure.

## 9. Clinic-user administration

Within an active tenant, the `admin` user can create, update, reset the password of, disable, and re-enable that tenant's `clinic_users` through Worker-authorised operations.

- The admin can create only `doctor` and `reception` accounts, not Super Admin accounts.
- The admin cannot assign an account to another tenant.
- Password reset is a credential-management action; no actor can view an existing password.
- Disabling a `clinic_user` immediately prevents new API access but preserves their existing audit history.
- Deleting a login account is not a normal workflow. Disable it so past actions remain attributable.
- `staff_profiles` remain independent; disabling a `clinic_user` must not deactivate or erase a doctor, helper, or receptionist staff record.

The Super Admin may manage the initial owner account and tenant-level access state as a platform operation. It does not manage clinic patient or staff-profile records as part of Control D1.

The clinic User Management workspace is a Worker-authorised view of these
Control-D1 accounts. It lists only the resolved tenant, permits only the
`admin` role to create or change doctor/reception logins, prevents self-disable,
uses row-version checks for changes, and delegates credential creation/reset to
Firebase Authentication without storing or returning passwords.

## 10. Super Admin boundary and audit

A Super Admin is a platform-control identity, not a clinic user. A platform request requires both a valid Firebase identity assertion and an enabled `platform_administrators` record in Control D1.

Super Admin authority covers tenant lifecycle, provisioning, binding/schema operations, clinic-user access recovery, backup/restore operations, and platform audit evidence. It does not grant routine access to a tenant's patient records, clinical records, patient files, staff-profile details, or clinic financial data.

Control D1 records a redacted audit event for every material platform action, including tenant creation, lifecycle changes, user access changes, binding changes, provisioning steps, schema changes, backup/restore actions, failures, and reconciliation. Audit events record actor, tenant, request/correlation ID, action, timestamp, safe reason, and safe outcome metadata. They never store passwords, tokens, raw patient data, or file contents.

### 10.1 Clinical starter-pack boundary

The platform may select a versioned **clinical starter pack** during tenant provisioning. This is a provisioning contract—pack code, version, count, and success/failure evidence—not a shared set of live clinic records in Control D1. The restricted provisioner copies the selected protocol headers and zero-price stages into the new tenant's own Clinic D1. From then on, the clinic edits only its local copies.

Super Admin may see which starter-pack version was applied to a tenant and may run a controlled add-missing seed for an existing tenant after its Clinic D1 schema upgrade. It must not view or change that clinic's configured stages, prices, patient-plan copies, or clinical history. A safe existing-tenant seed inserts only missing starter codes and never overwrites a clinic-defined protocol or price.

## 11. Safety rules

- Tenant, user, role, binding, and access checks happen before any Clinic D1 or R2 access.
- A request is denied if it resolves zero or more than one enabled `clinic_user` for the Firebase UID.
- The Worker treats `clinic_user` role and tenant ID as server-created context, never caller input.
- The public Worker does not perform unrestricted provisioning/control-plane actions.
- All controlled tenant operations are idempotent, lock-protected, retryable where safe, and reconcilable where uncertain.
- Data retention, exports, backups, and restores are defined by the dedicated R2 and backup documents; suspension/cancellation never authorises uncontrolled deletion.

## 12. Follow-on design work

The next documents must define:

1. the exact Clinic D1 schemas for `staff_profiles`, branches, and all operational records;
2. R2 object storage and file-upload/download authorisation;
3. backup, retention, restore, and cancellation evidence;
4. the API endpoint and payload contract for tenant and clinic-user administration.
