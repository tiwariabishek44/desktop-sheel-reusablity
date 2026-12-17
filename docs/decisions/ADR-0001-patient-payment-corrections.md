# ADR-0001: Patient payment corrections update current state with immutable history

- Status: accepted
- Date: 2026-11-01
- Owners: Dental SaaS
- Supersedes: patient-payment portion of the append-only rule in detailed architecture documents

## Context

The current patient billing workflow appends signed ledger adjustments for a payment correction or reversal. The original payment remains active, which makes the UI hard to understand and allows Finance projections to count a payment that was reversed. The clinic needs a simple Correct/Delete workflow while retaining a durable audit record.

## Decision

For patient payment rows, the current `patient_ledger_entries` row is the current effective state. A correction updates its amount and marks it `corrected`; a void sets amount and discount to zero and marks it `voided`. Every change inserts a separate immutable `patient_payment_correction_history` snapshot containing the before/after values, reason, actor, timestamp, and request ID in the same Clinic D1 transaction. Finance and balance projections count only recorded/corrected payments and never count voided payments. A payment void is not a cash refund.

Charge corrections and reversals continue to use linked compensating ledger rows. Existing historical adjustment rows are preserved and are not replayed during migration.

## Consequences

Staff can see the current amount/status without interpreting signed adjustments. Audit review retains every prior state. Payment corrections, voids, cached balances, audit events, and idempotency receipts must commit atomically. Finance and patient-ledger queries must use the effective status. The history table must not be updated or deleted through application commands. Real cash refunds remain a separate cash-out workflow.

## Alternatives considered

- Keep append-only payment adjustments: rejected because the original erroneous payment remains visible as active and current Finance queries can count it.
- Physically delete or silently overwrite a payment: rejected because it loses the correction audit trail.
- Update the payment row without a dedicated history record: rejected because reviewers could not reconstruct what changed.

## Verification

Implementation and staging rollout verification are tracked by [DEN-0014](../../tickets/verification/DEN-0014-complete-patient-payment-corrections-on-staging.md). The original local-only draft is [DEN-0013](../../tickets/verification/DEN-0013-auditable-patient-payment-corrections.md).

## References

- [07 Finance Data Model](../system/detailed-architecture/07-finance-data-model.md)
- [09 Patient Care Data Model](../system/detailed-architecture/09-patient-care-data-model.md)
