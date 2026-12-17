# Five-clinic launch — remaining work

**Purpose:** the complete, ordered work needed to move Dental SaaS from the
current staging state to one real Clinic-1 launch, then a controlled rollout to
five clinics. Trial and paid clinics use the same full system; trial is only
commercial status.

**Current decision:** do not accept real clinic records until the Clinic-1
launch gate below passes.

## Phase 1 — Correct the product users will actually see

### 1. Release the current frontend with the compatible Worker

- Build the staging frontend from the reviewed release commit.
- Deploy it only after the matching Worker is deployed.
- Record frontend commit, Worker commit, and Clinic D1 schema version together.
- Run an authenticated smoke test after deployment.

**Done when:** the hosted clinic UI is the reviewed release, not an older
Firebase Hosting build, and the smoke test passes after a browser refresh.

### 2. Complete the Finance overview correction

- Ensure Transaction Record receives all Worker-calculated overview values:
  purchases, supplier payments, supplier due, lab purchases, lab payments, lab
  due, and patient due.
- Remove any remaining browser-derived Finance total that can disagree with
  Clinic D1 source records.
- Add regression tests for goods supplier, lab supplier, partial payment, full
  payment, and a supplier of type `both`.

**Done when:** a purchase invoice appears in Purchases, its payment appears in
Supplier Payments and Transaction Record, and every Finance card reconciles to
the authoritative supplier statement after refresh.

### 3. Fix and prove the critical browser workflows

- Reproduce and fix the New Patient step-transition failure.
- Reproduce and fix the Lab Supplier Payment submission hang.
- Test patient intake through active case/treatment, charge, payment,
  prescription, lab order, lab invoice/payment, and completion.
- Test the browser X-ray upload, view, and withdrawal flow using synthetic
  data.

**Done when:** a clinic administrator can complete the whole path in the
hosted browser after a fresh sign-in, with every record visible in its
downstream patient, lab, and Finance views.

## Phase 2 — Make Clinic 1 recoverable and supportable

### 4. Implement tenant backup and restore

- Implement a controlled per-tenant D1 backup, R2 media recovery copy, and
  immutable manifest.
- Implement a controlled one-tenant restore operation that does not alter any
  other tenant.
- Define retention, backup ownership, and recovery permissions.
- Add backup failure/reconciliation states and audit evidence.

**Done when:** a synthetic tenant is backed up, restored to a recovery
database, and verified by schema version, record counts, checksums, and a
private-media retrieval test. Record the actual recovery time.

### 5. Establish pilot support operations

- Name the technical owner for Clinic 1 incidents.
- Set up one direct support channel for the clinic.
- Create an incident log with clinic, impact, start time, request/correlation
  ID, resolution, and follow-up.
- Document and test how to suspend one affected tenant without affecting
  another clinic.
- Document credential handoff, owner sign-in verification, and release
  rollback reference.

**Done when:** the team can identify, investigate, and isolate a simulated
Clinic-1 issue without exposing another clinic's data or interrupting it.

## Phase 3 — Prove tenant safety and repeatable onboarding

### 6. Make provisioning safe for sequential multi-clinic rollout

- Add a global lock/queue around shared Worker binding-manifest deployment.
- Make partial provisioning failures clearly reconcilable rather than
  re-running uncertain steps blindly.
- Keep provisioning controlled by Super Admin/CI; do not add customer
  self-service provisioning.
- Record every onboarding step, result, deployed versions, and operator.

**Done when:** two disposable tenants can be provisioned one after another on
the current release, each has its own verified Clinic D1, R2 prefix, schema,
admin login, and onboarding record.

### 7. Prove real cross-tenant denial

- Use two known disposable clinics and two authenticated accounts.
- Attempt to access Clinic A records/media through Clinic B credentials.
- Verify safe denial for patient, payment, lab, staff document, and media
  routes.
- Verify disabling a clinic user and suspending one tenant deny access within
  the documented boundary.

**Done when:** cross-tenant denial evidence is recorded for data and media,
and neither attempt leaks another clinic's existence or record details.

### 8. Check concurrency on high-value facts

- Test repeated/retried clinical-stage finalisation.
- Test two simultaneous payment attempts and ledger correction/reversal paths.
- Confirm idempotency/revision behaviour produces one attributable fact, not a
  duplicate charge, payment, or incorrect patient balance.

**Done when:** controlled concurrent tests pass, or a documented temporary
single-operator rule is actively applied for checkout/finalisation in Clinic 1.

## Clinic 1 launch gate

Clinic 1 may begin real use only after phases 1–3 pass and the following are
recorded:

1. reviewed frontend, Worker, and schema versions;
2. named clinic administrator and secure credential handoff;
3. tenant/branch/timezone/currency/profile verification;
4. synthetic end-to-end browser smoke test;
5. private X-ray upload/download proof;
6. backup/restore exercise result;
7. support owner, support channel, incident log, and rollback reference;
8. explicit Clinic-1 acceptance.

## Clinics 2–5 rollout order

```text
Clinic 1 -> observe daily use and resolve urgent issues
Clinic 2 -> repeat onboarding exactly from the checklist
Clinics 3–4 -> confirm multiple active tenant operations
Clinic 5 -> confirm the five-clinic pilot exit criteria
```

Do not activate all five on one day. Move to the next clinic only when the
previous clinic's onboarding evidence and early workflow results are accepted.

## Explicitly not required before the five-clinic pilot

- A new platform architecture or database redesign.
- A separate reduced-feature “trial” product.
- General availability, self-service sign-up, or unattended provisioning.
- The 10-clinic/50-clinic scaling work, except where a control above is needed
  to make the first five safe.
