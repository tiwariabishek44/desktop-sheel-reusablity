# Milestone: Grow to 10 Total Clinics

## Objective

Expand from five to ten total clinics while converting the most important pilot
lessons into reliable platform behavior.

At this stage the system is still gradually improving, but it should no longer
depend on the founders remembering every safety step manually.

## Product rule

Trial and paid clinics remain on the same product. Converting a clinic changes
commercial records only. It does not create a new tenant, move data, unlock a
different application, or enable a separate feature set.

## Required engineering improvements

### 1. Complete role-based authorization

Define a server-side permission matrix for at least:

- clinic administrator;
- doctor;
- reception/front desk.

Every sensitive Worker command must enforce the permission, not merely hide a
frontend menu. Include explicit allow and deny tests for:

- patient and clinical record access;
- prescriptions and clinical finalization;
- patient payments and corrections;
- clinic expenses and salary payouts;
- staff and account management;
- private patient and staff documents;
- treatment protocol administration.

Role work becomes mandatory before clinics give accounts to staff who are not
trusted full administrators.

### 2. Close financial and clinical race conditions

- Make clinical-stage finalization conditional on a successful pending-to-done
  state transition.
- Keep payment ledger insertion and derived balance updates consistent under
  concurrent requests.
- Prevent multiple active reversals or corrections for the same source entry.
- Ensure mutation, audit record, and idempotency receipt share the strongest
  available atomic boundary.
- Add parallel-request tests using different and repeated idempotency keys.

### 3. Improve frontend data loading

- Load feature data when that feature is opened.
- Keep patient search and directories paginated.
- Do not fetch every patient page during initial workspace mount.
- Add bounded list endpoints for growing finance, lab, staff, and reporting
  datasets.
- Measure with a realistic clinic dataset, not only an empty database.

### 4. Make provisioning repeatable

- Serialize shared Worker binding deployments.
- Make provisioning steps idempotent and safely resumable.
- Detect and recover orphaned D1 databases and partially created Firebase users.
- Run an automatic authenticated smoke test after activation.
- Preserve a per-tenant provisioning evidence record.

### 5. Coordinate schema and application releases

- Upgrade and verify clinic schemas before new Worker code depends on them.
- Track expected and observed schema versions for every tenant.
- Prevent deployment when a required clinic upgrade has failed.
- Use a pilot clinic/canary before releasing schema-dependent behavior to all
  tenants.
- Document rollback behavior for both code and schema changes.

### 6. Establish practical observability

- Structured API error logs with request IDs.
- Tenant-safe clinic identifier in operational events.
- Error-rate and latency monitoring.
- Alerting for repeated authentication, D1, R2, and 5xx failures.
- Version markers linking an incident to frontend, Worker, and schema releases.
- A dependency-aware health check for operator use.

### 7. Operationalize backup and recovery

- Script or automate per-clinic D1 recovery/export steps.
- Define recovery-time and recovery-point objectives appropriate to the pilot.
- Inventory R2 objects by tenant and document recovery handling.
- Perform a second recovery exercise using the same procedure another operator
  would follow.
- Record recovery evidence and any missing data.

## Testing baseline before Clinic 10

The release system should include:

- current unit and service tests;
- real D1 migration/integration tests for high-value commands;
- authenticated browser coverage for sign-in and the main clinic workflow;
- two-tenant isolation tests;
- per-role allow/deny tests;
- concurrent finalization and payment tests;
- a moderate realistic-data performance test;
- a post-deployment staging acceptance test.

The complete relevant test suite should run in CI before Worker deployment, not
only TypeScript checking.

## Operational improvements

- Publish a clinic onboarding runbook.
- Define support hours and escalation ownership.
- Keep a release calendar visible to the clinic-support person.
- Maintain clinic contacts and named administrators.
- Review incidents and repeated support requests every week.
- Record important pilot feedback as prioritized product work rather than
  applying ad hoc database changes.

## Security improvements

- Introduce MFA for platform administrators and plan it for clinic
  administrators.
- Add appropriate Worker rate limiting and abuse controls.
- Remove tracked passwords and keep deployment secrets only in approved secret
  storage.
- Add suitable frontend security headers.
- Validate uploaded file content beyond the browser-provided filename.
- Implement cleanup/reconciliation for abandoned upload intents and objects.

## Exit criteria

The system may move from 10-clinic rollout to broader gradual growth when:

- ten clinics can operate without manual code or database changes per clinic;
- role restrictions are enforced by the backend for non-admin users;
- clinical finalization and payment flows pass concurrent-request tests;
- schema upgrades have a verified staged rollout process;
- provisioning can recover safely from partial failure;
- clinic-level errors and latency are visible;
- a repeatable recovery process has succeeded;
- the main browser workflow is automatically tested;
- frontend performance remains acceptable with realistic patient history;
- no unresolved critical security, tenant-isolation, financial-integrity, or
  data-loss issue remains.
