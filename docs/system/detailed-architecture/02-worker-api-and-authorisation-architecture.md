# Sajilo Dental Worker API and Authorisation Architecture

**Status:** canonical target design
**Scope:** the Cloudflare Worker request boundary for the new SaaS platform. It defines no migration or change to an existing clinic deployment.
**Depends on:** [01 Cloudflare SaaS System Architecture](01-cloudflare-saas-system-architecture.md)

## 1. Decision summary

The central Cloudflare Worker is the only trusted application API. Firebase Authentication proves who signed in; the Worker and Control D1 decide whether that person may access the platform and which clinic database may be used.

The first release uses a strict one-credential-to-one-clinic rule:

```text
Firebase user credential
        -> exactly one enabled clinic_user
        -> exactly one active clinic tenant
        -> exactly one Worker-authorised Clinic D1 binding and R2 prefix
```

There is no clinic switcher, no browser-selected tenant for routine clinic requests, and no multi-tenant `clinic_user` membership in the first release. Clinic staff profiles are separate records and may be assigned to branches inside their own tenant.

## 2. Trust boundary

```text
Browser (untrusted)
  Authorization: Bearer <Firebase ID token>
  Idempotency-Key: <required on material writes>
                |
                v
Cloudflare Worker (trusted boundary)
  1. verify Firebase token
  2. resolve one active clinic_user in Control D1
  3. verify tenant, binding, and access state
  4. authorise capability for the endpoint
  5. validate command and apply business rules
  6. write Clinic D1 / R2 only through authorised server context
  7. record required audit evidence
                |
                v
Authorised Clinic D1 and tenant-scoped private R2
```

The browser must never be treated as authoritative for a tenant ID, role, D1 database ID or binding name, R2 key/prefix, price calculation, balance, or permission.

## 3. Authentication and clinic resolution

For every protected clinic API request, the Worker must do the following before reading clinic data:

1. Require a Firebase ID token in the `Authorization: Bearer` header.
2. Verify the token signature, `RS256` key ID, issuer, audience, expiry, issued-at/auth time, and subject against Firebase's published verification certificates on **every request**. Query Firebase Auth account state to reject a disabled identity or a token issued before the account's `validSince` revocation boundary. A successful account-state result may be reused only inside a Worker isolate for at most 15 seconds, keyed to the verified user and auth time; failures and denials are never cached.
3. Read the corresponding identity and its **single enabled `clinic_user`** from Control D1. A successful resolved access record may be reused only inside a Worker isolate for at most 15 seconds; it remains server-derived and the browser never supplies a tenant, role, or binding.
4. Confirm the tenant is active and access is enabled.
5. Confirm that the tenant has one verified, active, server-allowlisted D1 binding at the required schema version.
6. Build an immutable request actor context and authorise the endpoint capability.
7. Deny the request if any required fact is absent, stale, disabled, ambiguous, or inconsistent.

The Worker derives `tenant_id` from the resolved `clinic_user`. A normal clinic API request does not accept a `clinicId` selector. If a client sends one, it is ignored or rejected; it never changes the resolved tenant.

The bounded reuse window is an explicit availability/performance trade-off: a
disablement, role change, tenant suspension, binding change, or schema-status
change can take up to 15 seconds to reach a warm Worker isolate. A cold
isolate always performs the authoritative checks. If a future requirement
needs immediate cross-isolate revocation, it must add a coordinated revocation
mechanism rather than silently extending this cache.

The actor context is server-only and contains at least:

```text
firebase_uid
tenant_id
clinic_user_id
clinic_user_role
request_id / correlation_id
authorised_d1_binding
authorised_r2_prefix
```

Control D1 is the current access authority. A valid Firebase token with no enabled matching `clinic_user` has no clinic access.

## 4. Roles and backend capabilities

The product exposes three simple `clinic_users.role` values: `admin`, `doctor`,
and `reception`. Login users are separate from Clinic D1 `staff_profiles`: a
shared doctor-role login records chairside work, while the clinician responsible
for that work is selected from the staff directory.

The canonical workspace matrix, navigation rules, Work Entry payment behavior,
Reception payment collection, and clinic-user administration rules live
only in [11 Clinic Role Access Management](11-clinic-role-access-management.md).
That document controls first-version implementation and verification.

The `admin` role has full operational capability within that clinic. It does not permit a silent overwrite or physical deletion of final clinical facts, charges, payments, or receipts. Corrections remain new, linked, attributable records.

The Worker maps login roles to named capabilities. Route handlers must check a
capability, not merely trust a role string passed from the client.

## 5. Clinical completion, charge, and payment boundary

The Worker preserves the separation between chairside clinical work, the
resulting charge, and payment collection. The Reception payment UI and access
path are defined by
[11 Clinic Role Access Management](11-clinic-role-access-management.md):

```text
Doctor user completes today’s clinical work
  -> selects the doctor staff profile(s) and treatment stage(s) actually completed
  -> Worker validates the case, stage, selected doctor staff type, and pricing rule
  -> Worker finalises the clinical fact, records both the login user and selected doctor staff profile(s), and creates the resulting charge together

Receptionist opens today’s collection queue
  -> sees completed-work charge, earlier unpaid balance, and safe patient details
  -> records full or partial payment
  -> Worker creates immutable payment and receipt records
  -> Worker recalculates the derived balance in the same transaction
```

Clinical completion and the related charge must be one Worker-controlled Clinic D1 transaction. If either fails, neither becomes final. Payment is always a separate command and can be partial; it must never alter the original charge.

The Worker must not let a reception user fabricate a clinical stage completion. It must not let a doctor user alter a recorded payment by editing a clinical visit.

## 6. API shape and route groups

All API routes are versioned under `/v1`. The public route catalogue will be specified later; the architectural route groups are:

| Route group | Examples | Authority |
| --- | --- | --- |
| Clinic commands and reads | `/v1/patients`, `/v1/appointments`, `/v1/clinical-visits`, `/v1/treatment-cases`, `/v1/payments` | Resolved `clinic_user` and capability |
| Media operations | `/v1/media/upload-intents`, `/v1/media/{id}/download` | Resolved `clinic_user`, patient relationship, and capability |
| Clinic settings/staff | `/v1/clinic/settings`, `/v1/clinic/staff` | Clinic owner capability |
| Clinical reference data | `/v1/clinic/staff-references`, read-only treatment-protocol projections | Narrow role-derived reference capability; no salary or management authority |
| Platform administration | `/v1/platform/tenants`, `/v1/platform/memberships`, `/v1/platform/operations` | Separate Super Admin authorisation; no ordinary clinic-data access |
| Health | `/healthz`, internal readiness endpoints | No patient data; deployment/operations controlled |

The Worker accepts requests only from the official Dental SaaS and Super Admin web applications using explicit staging and production CORS origins. CORS is not authorisation; token verification and Worker capability checks remain mandatory.

## 7. Write safety and concurrency

### 7.1 Idempotency

Every material command requires an `Idempotency-Key`. At minimum this includes patient registration, appointment creation/change, clinical draft finalisation, treatment-stage completion, charge creation, payment, receipt generation, upload completion, staff/role change, and all platform operations.

The Worker records the key, actor, command scope, and safe request fingerprint. A repeated key with the same fingerprint returns the original result. A repeated key with different content is rejected. Keys are scoped to the actor and operation, not treated as globally interchangeable.

### 7.2 Optimistic concurrency

Mutable records such as patient profiles, appointment details, active treatment plans, and clinic settings carry a revision/version. A change must state the revision it was based on. When it no longer matches, the Worker returns a conflict instead of overwriting another staff member’s update.

Clinical facts and financial facts follow a stricter rule: after finalisation they are append-only. A correction is an authorised linked amendment, reversal, credit, or refund with a reason and audit evidence. Patient payment corrections are the explicit exception to the stored-row rule: the current payment row is updated with optimistic concurrency, while each before/after state is retained in immutable `patient_payment_correction_history` in the same transaction. A void sets the payment amount and discount to zero; it does not delete the row or issue a cash refund. Charge corrections remain linked ledger adjustments.

### 7.3 Transactions and validation

The Worker performs cross-record clinic commands in short Clinic D1 transactions. Validation includes authorisation, input shape, business state, ownership/relationship checks, pricing source, balance rules, and required safety fields. All SQL is parameterised; no HTTP input can choose a table, SQL fragment, D1 binding, or R2 prefix.

## 8. Audit, privacy, and file access

Every material action records a redacted audit event containing the actor, tenant, action, affected record type/ID, timestamp, request/correlation ID, and safe before/after or result metadata.

The Worker must also record sensitive access events, including clinical-record opening, export, patient-media download, role/access change, financial reversal/refund, and any future exceptional support access. Audit data must exclude tokens, passwords, raw medical attachments, and unbounded clinical-note content.

For files, the Worker authorises the actor and record relationship first. It then creates a short-lived, narrowly scoped upload or download mechanism. Permanent public URLs are forbidden. The precise R2 key format, file validation, retention, and restore process are defined in the R2 and backup architecture documents.

## 9. Error and denial model

The API returns consistent, safe errors. It must not disclose database IDs, Worker binding names, another clinic’s existence, internal permissions, tokens, stack traces, or raw provider errors.

| Situation | Response behaviour |
| --- | --- |
| Missing/invalid/expired authentication | `401` with a safe authentication error code |
| No enabled `clinic_user`, disabled tenant, missing binding, or missing capability | `403` or safe access-denied response; no tenant detail |
| Invalid request | `400` or `422` with field-level safe validation feedback |
| Record revision conflict | `409` with a safe refresh/retry instruction |
| Reused idempotency key with changed request | `409` with an idempotency-conflict code |
| Controlled maintenance/unavailable tenant database | `503` with correlation ID and retry guidance |
| Unexpected failure | `500` with correlation ID only; full evidence stays in protected logs |

The safe default is deny. The Worker must never guess a role, tenant, D1 binding, R2 prefix, or prior write result.

## 10. Platform operations

Clinic requests must be short-lived. Long-running or cross-system work—including tenant provisioning, generated binding deployment, schema upgrades, backup verification, restore, and reconciliation—runs as a durable controlled platform operation rather than inside an ordinary browser request.

Each operation has an initiator, status, idempotency key, ordered steps, error code, audit trail, and reconciliation path for partial failure. The normal public Worker has no broad Cloudflare account credential capable of creating arbitrary resources.

## 11. Implementation rules and open detail

- Authentication and authorisation occur before any Clinic D1 or R2 access.
- Handlers receive only the server-created actor context, never a raw caller-provided role or tenant context.
- Role-specific workspace and response restrictions follow [11 Clinic Role Access Management](11-clinic-role-access-management.md). Its first-version shared access to Patient Record, Treatment Progress, and Lab Tracker must not be narrowed by an older role assumption.
- All dates are interpreted in the resolved clinic timezone; financial values use whole-NPR integers and explicit currency.
- The API contract must later name every endpoint, request/response field, required capability, audit event, idempotency rule, and concurrency rule.
- The exact token-verification implementation, rate limits, and API payload schemas remain implementation details, but they cannot weaken the decisions in this document.
