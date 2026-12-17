# 50-Clinic System Readiness Plan

Status: active planning and staged implementation

Created: 2026-10-11

Scope owner: Dental SaaS platform and operations

First completed delivery ticket: [OPS-0001 — Establish production backup prerequisites](../../../tickets/done/OPS-0001-establish-production-backup-prerequisites.md)

Detailed backup delivery evidence: [Production Backup System Delivery Checklist](../completed/2026-10-11-production-backup-system.md)

## Purpose

Prepare the existing Dental SaaS platform to onboard and operate up to 50 clinics safely. This plan covers system, infrastructure, security, delivery, recovery, and operational work. It deliberately excludes new clinic-facing product features.

The work will be discussed and approved one item at a time. An item should receive its own ticket before implementation when it is large enough to require tracked delivery. This plan does not authorize a production deployment, migration, restore, deletion, secret rotation, or other production mutation.

Backup requirements below are readiness summaries only. Maintain backup work-package checklists, progress, dependencies, and evidence in the dedicated production backup plan linked above rather than tracking them independently in this file.

## Current position

- The Cloudflare account is on a paid plan, confirmed by the workspace owner on 2026-10-11. The former 10-D1 free-plan limit is not a blocker.
- The current architecture uses one Control D1, one Clinic D1 per tenant, a central Cloudflare Worker, Firebase Authentication, and private R2 storage.
- Tenant database selection and authorization are enforced by the Worker; the browser cannot choose a trusted D1 binding.
- Restricted tenant provisioning, Clinic D1 schema upgrades, backup creation, recovery verification, audit records, and environment-specific deployment workflows exist.
- Production provisioning, daily bounded tenant/Control D1 backups, backup freshness alerts, retention dry-runs, and the metadata-only operator health view have successful evidence.
- All six active production clinics and Control D1 reported healthy in the authenticated production Backup Health view on 2026-10-12.
- The repository passed TypeScript checks, lint, 49 clinic-web tests, 398 Worker tests, and the local build during backup-system completion on 2026-10-12.
- No pull-request CI gate, complete non-backup fleet observability, or 50-clinic capacity/load evidence has yet been recorded.

## Explicit exclusions

- New clinic-facing product features.
- Replacing the Cloudflare/Firebase architecture without measured evidence that a specific constraint requires it.
- Production changes merely because an item appears in this plan.
- Secrets, credentials, patient data, or private exports in documentation or tickets.

## Priority 0 — safe pilot operation

Complete these items before expanding beyond closely supported pilot clinics.

### 1. Repair production backup execution — completed

Detailed delivery tracking: production backup plan, work packages 1–3.

Acceptance:

- The production workflow completes successfully.
- Encrypted backup read-back and manifest verification pass.
- Failure and success states are visible without exposing protected data.

### 2. Back up every active tenant automatically — completed

Detailed delivery tracking: production backup plan, work packages 5, 6, and 9.

Acceptance:

- Every active tenant has daily verified backup evidence.
- A failed tenant backup is identifiable and retryable without duplicating a valid backup.
- Missing or stale backup coverage generates an operator alert.

### 3. Back up Control D1 — completed

Detailed delivery tracking: production backup plan, work packages 4 and 6.

Acceptance:

- A verified Control D1 backup exists on the defined schedule.
- A recovery exercise proves that the control-plane records can be reconstructed.

### 4. Implement backup retention — completed for dry-run enforcement

Detailed delivery tracking: production backup plan, work package 7.

Acceptance:

- Expired recovery artifacts are removed only by policy and with audit evidence.
- Active or held backups cannot be removed by ordinary cleanup.

### 5. Complete one-tenant restore and recovery — completed in staging

Detailed delivery tracking: production backup plan, work packages 2, 3, and 8.

Acceptance:

- A complete isolated recovery drill succeeds without changing another tenant.
- The restored clinic can complete approved authenticated smoke tests.
- The binding-switch and rollback procedure is documented and tested safely.

### 6. Add production monitoring and alerting

- [ ] Monitor Worker reachability, error rate, and latency.
- [ ] Monitor Control D1, Clinic D1, private R2, and authentication dependencies.
- [x] Monitor backup freshness and failures.
- [ ] Monitor schema drift, failed/stuck provisioning, and failed upgrades.
- [ ] Define alert destinations, severity, owner, acknowledgement, and escalation.

Acceptance:

- Important failures create an actionable alert.
- Alerts identify the environment and affected tenant without containing patient data.
- A test alert reaches the responsible operator.

### 7. Make failed provisioning recoverable

- [ ] Add a restricted inspect/reconcile operation for failed provisioning.
- [ ] Detect partial D1, R2, Worker-binding, Control D1, and Firebase state.
- [ ] Resume only from verified steps.
- [ ] Prevent duplicate databases, bindings, clinic records, or Firebase identities.
- [ ] Add approved cleanup for orphaned resources with explicit audit evidence.

Acceptance:

- Injected failures at each provisioning step can be reconciled safely.
- A retry does not create duplicate resources.
- The operator can see the cause, current state, allowed action, and final result.

## Priority 1 — controlled growth toward 10–25 clinics

### 8. Make schema upgrades fleet-safe

- [ ] Require a fresh verified backup before an affected tenant migration.
- [ ] Upgrade a canary tenant first.
- [ ] Upgrade remaining tenants in controlled waves.
- [ ] Add pause, resume, retry, and per-tenant reporting.
- [ ] Define backward-compatibility rules for mixed schema versions during rollout.
- [ ] Prevent one tenant failure from producing an unknown fleet state.

Acceptance:

- A deliberately failed tenant stops or isolates the affected wave safely.
- Already upgraded and not-yet-upgraded tenants remain identifiable and operable under the approved compatibility policy.

### 9. Add pull-request verification gates

- [ ] Run TypeScript checks, lint, tests, and builds on pull requests.
- [ ] Validate Control D1 and Clinic D1 migrations.
- [ ] Run tenant-isolation and authorization regression tests.
- [ ] Run dependency/security checks.
- [ ] Require successful checks before merging into the release branch.

Acceptance:

- A failing check blocks merge.
- The same required checks are reproducible locally.

### 10. Add fleet health to Super Admin

- [x] Show last successful backup and backup status per tenant.
- [ ] Show expected and observed schema versions.
- [ ] Show failed/stuck provisioning and upgrade operations.
- [ ] Show service-health exceptions and required operator actions.
- [ ] Keep normal patient, clinical, and clinic-finance data outside Super Admin.

Acceptance:

- An operator can identify every unhealthy tenant from one restricted interface.
- The interface exposes operational metadata only.

### 11. Establish production incident and support operations

- [ ] Create runbooks for login, database, missing-data, R2, backup, provisioning, migration, and security incidents.
- [ ] Define severity, response owner, escalation, clinic communication, and closure evidence.
- [ ] Exercise at least one simulated incident.

Acceptance:

- A new operator can follow the runbook without guessing credentials or destructive steps.
- The exercise produces a measured response and a documented improvement list.

### 12. Strengthen security operations

- [ ] Define API abuse protection and rate limits.
- [ ] Confirm administrator MFA requirements.
- [ ] Establish regular access reviews.
- [ ] Establish secret and backup-encryption-key rotation procedures.
- [ ] Add dependency-update automation and security review ownership.
- [ ] Define audit-log retention and protected-data logging rules.

Acceptance:

- Controls are implemented or evidenced in the owning platform.
- Rotation and access-removal procedures are tested without exposing secrets.

## Priority 2 — evidence required before 50 clinics

### 13. Run capacity, load, and cost testing

- [ ] Model 50 normally active clinics.
- [ ] Test several clinics active simultaneously and one unusually busy clinic.
- [ ] Measure authentication, Control D1, Clinic D1, Worker CPU, subrequests, R2, and important API latency.
- [ ] Measure provisioning, binding deployment, fleet upgrade, daily backup, and restore duration.
- [ ] Measure Cloudflare and Firebase usage and estimated cost per clinic.
- [ ] Record thresholds and the response when a threshold is approached.

Acceptance:

- Results demonstrate an agreed workload with acceptable latency, error rate, duration, and cost.
- Any bottleneck has a measured mitigation rather than an assumed rewrite.

### 14. Implement clinic suspension, cancellation, and offboarding

- [ ] Define suspension behavior without destroying recoverable data.
- [ ] Define controlled tenant data export where policy permits.
- [ ] Define contractual and legal retention periods.
- [ ] Separate cancellation from final physical deletion.
- [ ] Implement approved, audited deletion only after eligibility verification.

Acceptance:

- Suspending or cancelling one tenant does not affect another tenant.
- No ordinary workflow can immediately destroy clinic data.
- Export, retention, and deletion evidence is auditable.

### 15. Complete the 50-clinic readiness review

- [ ] Review at least 30 days of backup and alert evidence.
- [ ] Confirm successful scheduled restore drills.
- [ ] Confirm there is no unexplained schema drift.
- [ ] Review provisioning and upgrade failure-recovery evidence.
- [ ] Review capacity, cost, security, support, privacy, retention, and offboarding evidence.
- [ ] Record a go, conditional-go, or no-go decision for onboarding up to 50 clinics.

Acceptance:

- The decision cites current executable and operational evidence.
- Any accepted risk has an owner, deadline, and mitigation.

## Growth gates

### Gate A — 2–3 pilot clinics

- Successful daily Clinic D1/R2 and Control D1 backups.
- At least one complete restore exercise.
- Basic production alerts and a named support owner.
- Documented incident and provisioning-recovery path.

### Gate B — up to 10 clinics

- Fleet backup automation and visibility.
- Failed-provisioning reconciliation.
- Scheduled health checks and alerts.
- Pull-request CI gates.
- Repeatable onboarding acceptance.
- Initial load and cost measurements.

### Gate C — 10–25 clinics

- Canary and wave-based schema upgrades.
- Fleet schema and health reporting.
- Measured recovery time and automated retention.
- Security/access reviews and exercised support procedures.

### Gate D — up to 50 clinics

- At least 30 days of reliable operating evidence.
- Successful recurring recovery drills.
- Capacity and cost test accepted.
- Provisioning and upgrades recover safely from injected failures.
- Privacy, retention, offboarding, incident, and release governance accepted.

## Likely implementation boundaries

- Worker and platform operations: `apps/platform-worker/`.
- GitHub delivery automation: `.github/workflows/`.
- Shared operational documentation: `docs/operations/`.
- Architecture decisions and recovery policy: `docs/system/`.
- Operator fleet visibility: the independent `super-admin/` repository.
- Individual work tracking: `tickets/` in the repository that owns the change.

## Progress and decisions

- 2026-10-11: Initial readiness review completed.
- 2026-10-11: Cloudflare paid-plan status confirmed; the former 10-D1 free-plan constraint was removed from current operations documentation.
- 2026-10-11: Plan created. No implementation, deployment, migration, restore, deletion, or production mutation was authorized by creating it.
- 2026-10-11: `OPS-0001` established the empty private production backup bucket, separate R2 source/destination credentials, a dedicated D1 token, and GitHub production configuration. It did not run a backup or access Namo clinic data.
- 2026-10-12: The dedicated backup plan completed. Daily tenant and Control D1 backups, health alerts, retention dry-runs, a full isolated staging recovery/cutover/rollback drill, and authenticated staging/production backup-health views all passed. Production reported six healthy active clinics, zero requiring attention, and healthy Control D1.

## Final outcome

Not yet complete. When every applicable acceptance condition has current evidence, record the commits, tickets, workflow runs, recovery exercises, unresolved risks, and final readiness decision here, then move this file to `docs/plans/completed/`.
