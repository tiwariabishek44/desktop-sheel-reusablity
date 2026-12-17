# Doctor feedback implementation

## Purpose and observable outcome

Implement the three confirmed clinic requirements in `DOCTOR_FEEDBACK_REQUIREMENTS_2026-10-07.md`:

1. A required, editable Registration Date on New Patient, defaulted to the clinic's current date and stored separately from the technical creation timestamp.
2. Patient name/Record ID search across the complete directory regardless of the selected month or cohort filter.
3. Decimal-capable Finance inputs and backend validation for quantities, rates, monetary amounts, discounts, adjustments, and calculated totals, with explicit precision normalization.

The release is accepted when focused and full checks pass, the staging Worker is deployed from the exact reviewed revision, and an authenticated Namo staging session exercises the affected workflows through a locally served staging-flavour frontend.

## Verified starting facts

- Worktree: `dental-saas-cloudfare-staging-refresh`, branch `codex/cloudfare-staging-refresh-20261006`.
- Baseline reconciled with `origin/cloudfare-staging` in merge commit `e46e690` on 2026-10-08.
- Patient registration already stores `patients.registered_on` separately from `created_at`, and the intake API already requires `registeredOn`; the focused New Patient UI currently hides the shared encounter-date control.
- The current server-paged patient directory sends month/cohort criteria even when search text is present, so search can be silently narrowed.
- Purchase quantity is already stored with REAL affinity, while money/rate columns have INTEGER affinity but SQLite can preserve non-integral numeric values. Current Worker validators and several frontend input sanitizers reject decimals.
- Staging Worker deployment is performed by `.github/workflows/cloudfare-staging-deploy.yml` from the `cloudfare-staging` branch.

## Scope

- New Patient date presentation, validation, request behavior, tests, and patient workflow documentation.
- Directory-wide server search semantics, clear UI messaging, request/query tests, and product documentation.
- Decimal input/validation/calculation behavior across active Finance forms and Worker commands, plus regression tests.
- Staging-only backend release and authenticated local staging-flavour acceptance.

## Explicit exclusions

- No production deployment or production database operation.
- No Namo historical-patient correction or renumbering in this task.
- No deletion or rewriting of existing Finance facts.
- No frontend hosting deployment; acceptance uses the staging flavour locally.

## Implementation decisions

- Monetary values accept at most two decimal places and are normalized to two-decimal precision at validation/calculation boundaries.
- Quantities accept at most three decimal places and are normalized before multiplication.
- Existing API response types remain numeric for backward compatibility.
- When directory search text is non-empty, the request uses cohort `all` with no month range; clearing search restores the selected month/cohort criteria.
- Registration dates may not be empty, invalid, or later than the current clinic date.

## Milestones

- [x] M1: Focused New Patient Registration Date UI and Worker validation pass.
- [x] M2: Directory-wide search passes frontend request and Worker query tests.
- [x] M3: Decimal Finance inputs, validators, calculations, and focused tests pass.
- [x] M4: Full typecheck, lint, tests, staging build, and diff checks pass.
- [ ] M5: Staging Worker deployment and health verification pass.
- [ ] M6: Authenticated Namo staging acceptance through the local staging-flavour frontend is recorded.

## Safety and rollback

- Keep schema and API behavior backward-compatible with existing whole-number data.
- Deploy only the Worker to staging after local validation.
- If staging acceptance fails, stop before any production release and report the exact failing revision and behavior.
- Browser acceptance may create only clearly labelled staging test facts needed to prove write behavior; record them in the final evidence.

## Progress and discoveries

- 2026-10-08: Confirmed the three requirements and rebased the working baseline by merging current `origin/cloudfare-staging`; two frontend conflicts were resolved in favor of the newer server-paged patient directory while preserving refresh behavior.
- 2026-10-08: Implemented and verified all three requirements. Typecheck, lint, 381 unit tests, staging frontend build, and whitespace checks pass.

## Final outcome

In progress.
