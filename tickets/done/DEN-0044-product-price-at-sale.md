# DEN-0044 — Enter product price when recording a patient sale

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-17 |
| Updated | 2026-11-17 |

GitHub tracking issue: [#120](https://github.com/Business-It-Partners/dental-saas/issues/120)

## Problem

The product create/edit form requires a default patient-sale price. The clinic
wants the catalogue default to be NPR 0 and to enter the actual amount when
staff records each patient sale.

## Desired outcome

Patient-sale products can be saved with a zero catalogue price. The patient
sale flow asks staff for the actual unit price and only records a positive
amount. Existing sale records continue to show their original recorded amounts.

## Scope

- Remove the default selling price input from product create/edit and send 0
  for products offered to patients.
- Allow a zero catalogue price in Worker validation, clinic D1 constraints,
  triggers, and product selection responses.
- Set existing patient-sale catalogue defaults to 0 in the migration; these are
  product settings, separate from recorded sale prices.
- Require the actual unit price on each new patient sale; do not prefill it
  from the product catalogue.
- Display that patient-sale pricing is entered per sale rather than presenting
  a zero catalogue amount as the sale price.
- Preserve existing patient sale records and positive unit-price validation.
- Update the relevant finance workflow and data-model documentation.

## Out of scope

- Changing supplier purchase prices, stock, inventory valuation, or recorded
  patient sale history.

## Release scope

- Release the feature through `cloudfare-staging`, validate it there, then
  promote the reviewed change to `production`.
- Apply the clinic D1 migration in both environments through the repository's
  deployment workflows. In each environment, sellable product catalogue
  defaults become 0; recorded sale-line amounts remain unchanged.

## Acceptance criteria

- [x] Product create/edit has no default selling price field and sends 0 when
      patient sales are enabled.
- [x] Worker saves and returns a sellable product with a zero catalogue price.
- [x] A zero-price product appears in patient-sale product selection.
- [x] Staff must enter a positive unit price to record a sale; the sale form
      does not silently use a catalogue price.
- [x] The clinic D1 migration allows zero catalogue price while sale-line
      amount and unit-price constraints remain positive.
- [x] Existing patient-sale catalogue defaults become 0, while existing sale
      records and their amounts remain unchanged.
- [x] Product list/detail and finance workflow documentation accurately
      describe per-sale pricing.

## Impact and dependencies

- Frontend: Browser Edition Finance product list and Product Sold app.
- Backend/API: Worker product validation and patient-sale product listing.
- Data/migrations: clinic D1 product catalogue price constraint and triggers.
- Authorization/security: no changes; existing finance capabilities remain.
- Operations/deployment: staging and production promotions are complete. The
  production workflow upgrades every active clinic database.
- Documentation: finance workflow and detailed finance data model.
- Dependencies or decisions: ticket ID `DEN-0044` was supplied by the requester.

## Implementation plan

1. Remove the product-form field and send 0 for patient-sale products.
2. Update Worker validation and all product-sale list consumers so zero is a
   valid catalogue value but never a valid recorded sale-line price.
3. Add a clinic D1 migration that permits zero for the catalogue value and
   relaxes only the catalogue trigger; retain positive sale-line constraints.
4. Update finance documentation.

## Verification

- Passed: staging deployment workflow checks and Worker tests; staging Worker
  version `8ed04580-a0dc-4a43-afba-261261df8415` is healthy.
- Passed: the staging Clinic D1 migration upgraded both active staging clinics
  to schema `2026.11.17.25`; existing sale-line data was preserved.
- Passed: authenticated local staging-flavour browser acceptance confirmed
  product catalogue forms omit the default price and patient sales require a
  per-sale amount. No sale was submitted during acceptance.
- Passed: staging frontend deployment; the staging Hosting URL returns HTTP 200.
- Passed on the production-promotion candidate: `npm run typecheck`,
  `npm run lint`, `npm test` (107 clinic-web tests, 6 Browser Edition contract
  checks, and 494 Worker tests), `npm run build:production`, and
  `git diff --check`.
- Passed: production build output scan found no staging or localhost URLs.
- Passed: production Worker and Clinic D1 deployment; every active production
  clinic schema upgrade succeeded at `2026.11.17.25`.
- Passed: production Worker health returned HTTP 200 with environment
  `production` and status `ok`.
- Passed: production frontend deployment; both the Hosting URL and
  `app.granddentalclinics.com` returned HTTP 200.
- No patient sale was submitted during release verification; existing sale
  records were not modified by the migration.

## Delivery record

- Code status: Implemented on `feature/DEN-0044-product-price-at-sale` from
  `origin/cloudfare-staging`.
- Commit: `a41e8bc` (`feat(DEN-0044): enter patient product price at sale`).
- Staging PR: [#121](https://github.com/Business-It-Partners/dental-saas/pull/121),
  merged to `cloudfare-staging` at `fe9f2b544b3f0329bc19b03b27fb8a89887b7e7f`.
- Staging Worker/database run: [44079503314](https://github.com/Business-It-Partners/dental-saas/actions/runs/44079503314).
- Staging frontend run: [44080438040](https://github.com/Business-It-Partners/dental-saas/actions/runs/44080438040).
- Production promotion PR: [#122](https://github.com/Business-It-Partners/dental-saas/pull/122),
  merged at `29381818b6b6c1296c1183be1182e362b9c156c1`.
- Production backend/migration run: [44081483566](https://github.com/Business-It-Partners/dental-saas/actions/runs/44081483566);
  Worker version `46a979e0-f79e-404b-a2d7-333061500259`.
- Production frontend run: [44081799072](https://github.com/Business-It-Partners/dental-saas/actions/runs/44081799072).
- Live production URLs: `https://app.granddentalclinics.com/` and
  `https://sajilo-dental-saas-prod.web.app/` both returned HTTP 200.

## Status history

- 2026-11-17 — Ready: requester approved implementation and assigned
  `DEN-0044`.
- 2026-11-17 — In Progress: implementation started on a staging-based feature
  branch.
- 2026-11-17 — Verification: staging Worker, database migration, frontend
  deployment, and authenticated local staging-flavour acceptance passed.
- 2026-11-17 — Done: production promotion merged, all active Clinic D1
  migrations and Worker deployment succeeded, production frontend deployed,
  and health/Hosting URLs returned HTTP 200.

## Remaining work

- None.
