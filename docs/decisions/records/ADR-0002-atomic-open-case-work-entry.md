# ADR-0002: Commit open-case clinical drafts through one Worker command

- Status: accepted
- Date: 2026-10-04
- Owners: DentMitra
- Supersedes: the Open-case portion of the immediate canal-save rule documented
  in `product/workflows/treatment-and-work-entry.md`

## Context

The Open-case Work Entry UI presents one multi-tab clinical draft, but plan,
odontogram, canal, final clinical work, and payment mutations were issued as
separate browser calls. Canal Save Readings could create a treatment plan before
the clinician's final save, leaving partial durable facts when the workflow was
cancelled or a later call failed. Canal sessions also required one staff doctor
even though participating clinicians are recorded against completed treatment
stages and the authenticated clinic user is retained for audit attribution.

## Decision

For an existing open case, the browser keeps non-media clinical edits as draft
state and submits them through the idempotent `/v1/work-entry/commit` command.
The Worker validates and resolves new plans, stage completion, odontogram changes,
canal sessions, periodontal entries, prescriptions, lab requests, follow-up,
authorised payment, and case disposition, then writes the resulting Clinic D1
statements in one batch. Canal sessions do not require a separate responsible
staff doctor. Private media remains a separate R2 lifecycle.

## Consequences

- Cancelling before final save no longer persists a treatment plan merely because
  canal measurements were entered.
- The Worker owns ordering and identifier resolution between new plans and their
  canal sessions.
- Payment submitted in this command must be capability-gated separately.
- Migration `0016` copies historical canal sessions into additive v2 tables
  where `recorded_by_staff_id` is nullable; new sessions omit that attribution.
- A larger command contract and service test surface replace several browser-side
  orchestration steps.

## Alternatives considered

- Fix only the comma-separated doctor lookup: rejected because it preserves
  premature canal/plan persistence.
- Continue independent commands with compensating cleanup: rejected because
  clinical and financial partial success is harder to explain and reconcile.
- Include media bytes in the commit: rejected because private R2 transfer is not
  part of a Clinic D1 transaction.

## Verification

- Worker parser/service/controller tests for expanded commit fields, payment
  capability, idempotency, and conflict behavior.
- Frontend tests and type checking for state-only Canal Save Readings.
- Clinic migration verification and staging deployment evidence recorded in the
  associated execution plan.

## References

- `apps/clinic-web/src/features/work-entry/`
- `apps/platform-worker/src/clinic/work-entry/workEntry.routes.ts`
- `apps/platform-worker/src/clinic/patients/internal/patientCare.service.ts`
- `apps/platform-worker/migrations/clinic/`
