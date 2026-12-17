# DEN-0013 — Auditable patient payment correction and void workflow

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-01 |
| Updated | 2026-11-03 |

## Problem

Patient payment corrections currently append signed adjustment rows while leaving the original payment unchanged. Finance projections can continue to count a payment that staff reversed. The correction input is also an adjustment to patient due, not the corrected payment amount staff expect to enter.

## Desired outcome

Staff can correct or void a payment with two clear actions. The payment row shows its current amount and status, a separate immutable history table preserves before/after details, patient balances use the current effective payment, and Finance counts only valid current payments.

## Scope

- Add payment status and a dedicated payment correction history table through a versioned Clinic D1 migration.
- Correct and void payment rows atomically with balance-cache, audit, and idempotency updates.
- Preserve the existing append-adjustment behavior for charge corrections and reversals.
- Update patient ledger and Finance projections and expose Correct/Delete (void) in Finance and the patient ledger UI.
- Build and run the local staging-flavour browser app and local Worker code preview.
- Update the finance architecture and patient billing workflow documentation.

## Out of scope

- Deploying the Worker or browser app, or applying a migration to Cloudflare staging D1.
- Recording cash refunds; a refund is a separate cash-out workflow.
- Rewriting historical charge corrections or removing existing adjustment rows.

## Acceptance criteria

- [x] Payment correction updates the existing row amount/status and stores old/new values, reason, actor, timestamp, and request ID in immutable correction history.
- [x] Payment void sets its amount and discount to zero and status to voided without deleting the row.
- [x] Patient due, collected totals, payment reports, and Finance cash-in use the effective payment state and exclude voided/legacy reversed payments.
- [x] Admins can correct or void active payments in Finance; patient-ledger labels are English and ledger dates use the Bikram Sambat calendar with Latin digits.
- [x] Existing charge correction/reversal behavior remains intact.
- [x] Relevant architecture docs and browser app API/import records describe the workflow.
- [x] Worker and clinic-web typechecks pass; both browser package builds pass; the staging-flavour app and Worker start against loopback/local D1. Package-level typecheck limitations are recorded in Verification.

## Impact and dependencies

- Frontend: Patient Record ledger and Finance Patient Payments.
- Backend/API: existing correct/reverse commands, with payment-specific current-row semantics.
- Data/migrations: Clinic schema migration 2026.11.01.17.
- Authorization/security: existing `finance.manage`, row versions, idempotency receipts, and audit trail remain required.
- Operations/deployment: local preview only; remote migration and deployment are not included.
- Documentation: finance data model, system architecture, patient-care data model, and browser package API contract.
- Dependencies or decisions: preserve legacy linked adjustment rows without reapplying their balance effect.

## Implementation plan

Add `status` and void metadata to `patient_ledger_entries`, plus a dedicated typed snapshot history table. The Worker will update payment rows and history in one D1 batch, while charge correction/reversal commands keep their existing linked adjustment semantics. All payment projections will filter effective statuses and legacy reversals. The UI will use the existing authorized correct/reverse routes, presenting payment reversal as Delete/void.

## Verification

Passed:

- Worker `npx tsc --noEmit`.
- SaaS clinic-web `npx tsc --noEmit`.
- Finance source `npx tsc --noEmit --skipLibCheck`.
- Finance 1.7.17 and Patient Record 1.0.12 production bundle builds.
- Local-only D1 migrations applied through Clinic schema version 17; no remote D1 was accessed.
- Local browser app returned HTTP 200 at `http://localhost:3003`; local Worker `/health` returned `environment: cloudfare-staging` at `http://127.0.0.1:8788`.
- `git diff --check` and changed JavaScript syntax checks.

The normal Finance package typecheck reports the existing package-export typing issue for `@sbmdkl/nepali-date-converter`; the isolated Patient Record package typecheck also reports missing CSS module declarations, `@vitejs/plugin-react`, and the same converter typing issue. Both production bundles build successfully. Browser/manual UI review remains for local preview. No automated tests were run.

## Delivery record

- Code status: Implemented; awaiting local preview review
- Commits: None
- Pull request: None
- Staging: Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-11-01 — Ready: user approved implementation on the Cloudflare staging codebase and requested a local staging-flavour run; no remote deployment or migration was requested.
- 2026-11-01 — In Progress: implementing the payment-specific current-row and immutable-history workflow.
- 2026-11-01 — Verification: local migration, Worker, browser bundle builds, typechecks, and loopback preview startup completed; remote staging and production remain untouched.

## Remaining work

No remote migration or deployment is included in this ticket. Local browser review is available at `http://localhost:3003`.
