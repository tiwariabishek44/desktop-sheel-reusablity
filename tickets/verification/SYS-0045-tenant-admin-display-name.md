# SYS-0045 — Tenant admin display name

Status: Verification

## Outcome

Return the existing clinic administrator display name and clinic address in the platform tenant list so Sphiron can show them without per-tenant detail requests.

## Scope and acceptance

- [x] Add `adminDisplayName` to each existing tenant list row without removing existing fields or changing authorization.
- [x] Update the Sphiron tenant directory to show Tenant, Admin, Status and Actions.
- [x] Verify the production-targeted Worker TypeScript check and document the result.
- [x] Deploy the Worker to production and record release evidence.
- [x] Verify the admin display name in an authenticated tenant list and desktop view.
- [x] Add the existing nullable clinic address to the tenant list and display it in Sphiron.
- [x] Verify and deploy the additive address response to production.
- [ ] Verify address values in the authenticated desktop directory.

No database schema change is required. Production deployment was explicitly requested; staging is out of scope. The user approved running the production workflow, including its test, Control D1 migration, and clinic schema upgrade steps.

## Evidence

- The Worker TypeScript check passed against matching dependency lockfiles.
- The Worker suite passed: 56 files, 494 tests.
- Address follow-up: Worker TypeScript and Sphiron build passed; Worker suite passed again (56 files, 494 tests).
- Sphiron's build passed with the additive field optional for compatibility with the existing Worker.
- Production Worker deployed from `c6c4c62eb9d1102a6090216576b9eb5ca8b49dc6` in successful workflow run `46147099907`; the approved migration and clinic schema upgrade steps passed.
- Production `/health` returned HTTP 200 and status `ok` after deployment. The user supplied a screenshot showing admin names in the production desktop directory.
- Address follow-up deployed from `abbd44018044b28685f75272618d6ffcad58c591` in successful production workflow `46147853846`; production `/health` returned HTTP 200 and status `ok`. Authenticated address display verification remains pending.
