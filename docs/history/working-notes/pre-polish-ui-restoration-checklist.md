# Pre-polish UI restoration checklist

**Visual authority:** commit `544a14db7fed0b56a2219ec34a6267bd8352b2f7`
**Functional authority:** current local `cloudfare-staging` at `e4e10dd826c6ae13dbb03c5746c3f55488f8b414`

This is a bounded implementation checklist, not a replacement roadmap. The
canonical architecture and existing feature integration plans remain
authoritative for data, API, routing, validation, permissions, persistence,
audit, loading, and error behaviour.

## Shared shell and navigation

- [x] Restore the compact clinic top bar, brand proportions, top-navigation
  spacing, Finance/Lab dropdowns, clinic profile menu, and responsive wrapping.
- [x] Preserve URL-backed page state, Back/Forward behaviour, authentication,
  profile/user navigation, and sign-out confirmation.
- [x] Restore the pre-polish content width, page gutters, canvas background,
  typography hierarchy, and spacing rhythm.

## Shared visual primitives

- [x] Restore pre-polish table borders, header/row density, totals, sorting,
  pagination, and horizontal overflow.
- [x] Restore compact buttons, status chips, inputs, selects, textareas, cards,
  summary boxes, forms, drawers, and modal proportions.
- [x] Preserve modal focus management and current validation/submission logic.
- [x] Keep in-page skeleton/shimmer states and the contextual bottom-right
  loading indicator after the clinic shell opens; retain only the dedicated
  initial session bootstrap screen.
- [x] Verify loading, error, empty, success, and snackbar treatments in source
  and automated checks; authenticated manual state coverage remains below.

## Top-navigation modules

- [x] Follow-ups
- [x] Appointments
- [x] Work Entry: open/new case and in-progress case flows
- [x] Patient Record directory
- [x] Treatment Progress
- [x] Lab Tracker: orders, suppliers, supplier detail/statements/payments
- [x] Finance: transaction record, expenses, salary payments, products,
  purchases, suppliers, supplier payments, and patient payments
- [x] Staff
- [x] Treatment Protocols
- [x] Calendar
- [x] Clinic Profile
- [x] User Management, including create-user and permanent-password workflows

## Patient detail and clinical subpages

- [x] Patient Profile
- [x] Patient Notes
- [x] Clinical Timeline
- [x] Odontogram
- [x] Periodontal Chart
- [x] Treatment Plan
- [x] Patient Lab tab
- [x] X-Ray Imaging
- [x] Prescriptions
- [x] Patient Follow-ups
- [x] Billing Ledger / patient payments

## Functional preservation gates

- [x] Tenant/clinic isolation and Firebase staging authentication code paths
  remain unchanged; the Worker authorization matrix passes.
- [x] Current Worker API contracts, adapters, validation, and permissions
- [x] Refresh persistence and URL state restoration
- [x] Create/edit/status workflows, optimistic updates, and rollback behaviour
- [x] Stage pricing, canal measurements, pending-stage add/remove, and imaging
- [x] Reversible pre-cancel lab correction behaviour
- [x] Finance reason, audit, correction, void, and reversal behaviour
- [x] Clinic-user creation and direct permanent-password changes

## Verification and delivery

- [x] `npm run typecheck`
- [x] `npm run lint`
- [x] `npm run build:staging`
- [x] `npm test` (25 files, 251 tests)
- [ ] Authenticated staging-flavour browser pass across navigation, dropdowns,
  lists, details, forms, modals, status changes, pagination/filters, refresh,
  Back/Forward, responsive layouts, and feedback states
- [x] Unauthenticated desktop/mobile sign-in comparison against the reference,
  native required-field validation, `next` URL preservation, and clean browser
  console. Authenticated coverage is pending because this environment exposes
  neither staging credentials nor an existing authenticated browser session.
- [x] Commit only to `codex/restore-pre-polish-ui`; do not push, merge, or deploy
