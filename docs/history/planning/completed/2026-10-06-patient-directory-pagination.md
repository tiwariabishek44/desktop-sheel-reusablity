# Patient Directory Server Pagination

## Purpose

Replace the clinic patient directory's eager all-record download with bounded server-side cursor pagination and server-side search, while preserving tenant isolation and loading patient clinical details only after selection.

## Verified starting state

- Worktree: `/home/master-x/Desktop/fewa_demo/dental-saas-refresh-fixture`.
- Branch: `codex/refresh-fixture`, based on `origin/cloudfare-staging` at `8456d16`.
- The Worker already returns at most 20 visible patients and a patient-number cursor.
- The clinic frontend currently follows every cursor sequentially and only publishes rows after the entire directory is downloaded.
- The Namo staging tenant has 1,840 active patients. The existing path made 92 sequential requests and took approximately 36.2 seconds in a read-only measurement.

## Scope

- Keep cursor pagination inside the Worker and expose bounded limit, search, cohort/month filtering, totals, and next-cursor metadata.
- Load and display one patient page at a time in the clinic frontend.
- Debounce backend search and reset pagination when search/filter values change.
- Support Previous and Next through cached cursors without offset scans.
- Keep full patient clinical data lazy and patient-specific.
- Add backend and frontend tests.
- Integrate the shared clinic refresh actions from commit `d6d8eec` and verify both features together.
- Deploy the Cloudflare staging Worker and staging frontend after validation, then verify the isolated staging tenant.

## Exclusions

- No production deployment or production database access.
- No Clinic D1 migration or patient-data mutation.
- No production deployment or production branch update.

## Milestones

- [x] M1: Backend contract and repository queries support bounded paging, filters, and totals.
- [x] M2: Patient Record renders one server page and performs server-side search/filtering.
- [x] M3: Targeted and repository-wide validation passes.
- [x] M4: Staging Worker deployment and authenticated read-only verification pass.
- [x] M5: Staging frontend deployment and HTTP acceptance pass.

## Safety and rollback

- The endpoint remains backward compatible for callers that send only `q` and `cursor`.
- All SQL ordering/filter fragments are selected from fixed server-side values; browser input is bound as parameters.
- The change is read-only and introduces no database migration.
- Rollback is the previous staging Worker revision; no stored data requires reversal.

## Progress and evidence

- 2026-10-06: clean worktree created from current `origin/cloudfare-staging`.
- 2026-10-06: current eager path measured at 92 requests for 1,840 records, approximately 36.2 seconds.
- 2026-10-06: shared refresh actions integrated; frontend lint/typecheck, 25 frontend tests, Worker typecheck, 309 Worker tests, and staging frontend build passed.
- 2026-10-06: feature-branch workflow dispatch was rejected by the staging environment branch protection before any deployment; release continues through the protected `cloudfare-staging` branch.
- 2026-10-06: staging Worker deployment `37434811723` passed at commit `c0f2366`; health reported `cloudfare-staging` / `ok`.
- 2026-10-06: authenticated Namo verification returned 25 of 1,840 patients, a valid next page, and one exact `NAMO-0001` search result.
- 2026-10-06: staging frontend deployment `37435065543` passed at commit `c0f2366`; live login and clinic routes returned HTTP 200.
