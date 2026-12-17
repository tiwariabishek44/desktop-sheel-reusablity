# DEN-0033 — Implement Phase 1 finance sales and clinic money accounts

| Field | Value |
| --- | --- |
| Status | Finance read-failure fix deployed to staging; clinic-owner acceptance pending |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-12 |
| Updated | 2026-11-14 |

## Problem

The Finance module records clinic charges, receipts, expenses, payroll, purchases,
and supplier payments. It does not yet provide named cash, bank, and wallet
accounts with balances derived from the money movements posted to each account.
Product sales also need a sale-time unit choice that is independent of the
supplier-purchase unit.

## Desired outcome

Clinic users can record patient product sales and see how actual clinic money
enters, leaves, and transfers between the clinic's cash, bank, and wallet
accounts. Account balances and statements are calculated from auditable
movements, while patient dues and supplier balances continue to follow their
existing source records.

This ticket implements Phase 1 in [Finance and Accounting Phases](../../docs/product/finance-and-accounting-phases.md).

## Scope

- Build on the product-sale foundation in [DEN-0015](../verification/DEN-0015-record-product-sales-to-patients.md); do not duplicate or remove its existing patient-charge and item-snapshot behavior.
- Let each sale line select a sale unit from a dropdown, then enter quantity and rate for that sale. Store the selected unit and sale-time values with the item snapshot. Keep supplier-purchase units separate; do not convert units or change stock quantities.
- Keep the product-sale amount as a patient charge. Record any received money as a separate patient receipt and link that receipt to the clinic account that received it. Do not allocate a receipt between treatment and products.
- Keep all patient receipt entry inside Finance. Work Entry records clinical work and its charges only; it does not collect payments or include payment data in its clinical commit. Patient Record may show the ledger but does not collect receipts.
- Let a clinic create and manage named Cash, Bank, and Wallet accounts, record an opening balance with an effective date, and deactivate an account while retaining its history. Store only operational display details; do not store banking credentials.
- Record linked account movements for actual patient receipts, supplier payments, salary payouts, and clinic expenses. A purchase or other bill remains separate from its later payment. Do not create money movements for unpaid charges or bills.
- Support transfers between clinic accounts with linked outgoing and incoming movements. A transfer changes account balances but is not income or expense.
- Derive account balances and account statements from opening entries and linked movements; do not persist an independently editable current balance.
- Preserve existing tenant isolation, capability checks, audit metadata, idempotency, and financial correction patterns.
- Keep the generated Finance script within the trusted app loader's 1 MiB limit, and fail the Finance build if it exceeds that limit.
- Implement and verify in this worktree, then deliver through a reviewed PR to `cloudfare-staging`. Production is outside this ticket.

## Out of scope

- Phase 2 accounting: chart of accounts, balanced general ledger, trial balance, profit and loss, balance sheet, tax treatment, financial-period closing, and accounting policies.
- Inventory management: purchase-to-sale unit conversion, stock movements, on-hand quantities, valuation, expiry tracking, and cost of goods sold.
- Bank or wallet API connections, statement imports, automated reconciliation, and payment-gateway integrations.
- Allocating a patient payment across treatment and product charges.
- Product-sale correction or void behavior already tracked separately from this Phase 1 scope.
- Retroactively assigning existing historical transactions to newly created accounts without an explicit clinic-provided mapping.

## Acceptance criteria

- [ ] A product sale line can use a sale-time dropdown unit independent of the catalog's supplier-purchase unit; the selected unit, quantity, rate, and line amount are snapshotted on the sale.
- [ ] Sale totals are calculated and validated by the Worker. A sale creates the existing patient charge; only money actually received creates a patient receipt and account inflow. Patient dues remain correct.
- [ ] Clinics can create Cash, Bank, and Wallet accounts and record a dated opening balance. Opening balances appear as auditable opening movements, and account balances are calculated from movements.
- [ ] Patient receipts, including receipts collected with a product sale, link to one active clinic account. Receipts remain separate from patient charges.
- [ ] Patient receipts are entered only through Finance. Work Entry and Patient Record expose no receipt-collection action, and a Work Entry clinical commit cannot write a receipt.
- [ ] Supplier payments, salary payouts, and clinic expense payments link to the account used. Supplier purchases and other bills do not reduce an account balance until payment is recorded.
- [ ] A transfer records linked, equal outgoing and incoming movements in one operation. Transfers affect both account balances and are excluded from income and expense totals.
- [ ] Account statements show the opening balance and dated, source-linked inflows, outflows, and transfers; the ending balance equals the opening balance plus inflows minus outflows, including transfer legs.
- [ ] Existing transactions before account setup remain unchanged and are not silently assigned to an account. A clinic can establish the new account ledger using an opening balance and effective date.
- [ ] Account setup and transfer actions require the existing finance-management capability. Patient receipts use the existing patient-payment collection capability and can post only to active clinic accounts; no capability is widened implicitly.
- [ ] Worker authorization and all account reads/writes remain tenant-bound. Commands are retry-safe, movements preserve an auditable source reference and recording user, and corrections follow the established non-destructive financial correction pattern.
- [x] The reproducible Finance package is below the trusted app loader's 1 MiB script limit; its build rejects oversized output.
- [ ] Finance starts successfully from the staging desktop app after the frontend release.
- [ ] Local migrations, API behavior, account calculations, permissions, and relevant user flows are verified. Finance data-model and workflow documentation is updated.
- [x] The reviewed change is merged to `cloudfare-staging`, the Clinic schema verification and Worker deployment succeed, and the staging frontend is deployed and checked. Production is not part of this ticket.
- [x] Regression coverage confirms the Money Accounts movement reads stay within D1's compound-query limit, salary history accepts its nullable account link, and expense rows remain visible if account lookup fails.

## Impact and dependencies

- Frontend: Finance product-sale form, account management, account activity/statement, and payment forms that select an account.
- Backend/API: account master records, account movements, transfers, source-transaction linkage, account statements, and sale-time unit snapshots.
- Data/migrations: Clinic D1 schema additions for accounts and movements; preserve existing financial and patient-ledger records.
- Authorization/security: tenant-bound Worker access; preserve `finance.manage` and `patient_payments.collect` boundaries.
- Operations/deployment: staging release through a reviewed PR and the documented staging workflows; no production release.
- Documentation: [Finance and Accounting Phases](../../docs/product/finance-and-accounting-phases.md), the Finance data model, and [Inventory and Payments Workflow](../../docs/product/workflows/inventory-and-payments.md).
- Dependencies or decisions: build on [DEN-0015](../verification/DEN-0015-record-product-sales-to-patients.md). The supported sale-unit options and exact account display fields must be documented during local design before their UI is finalized. Opening balances establish each clinic's account-ledger starting point; historical transactions are not backfilled automatically.

## Implementation plan

1. Review the current Finance data model, payment commands, salary/expense/supplier payment flows, and DEN-0015 sale implementation in this worktree.
2. Define Clinic D1 account and movement records, source links, opening-balance treatment, and transfer integrity rules.
3. Add tenant-bound Worker commands and reads with existing capabilities, audit records, and idempotency protections.
4. Connect patient receipts, supplier payments, salary payouts, expenses, and transfers to account movements without double-counting source transactions.
5. Update Finance UI for account setup, account selection on money movements, statements, and sale-time units.
6. Run local checks and migration smoke verification, review data-integrity and role boundaries, then update the Finance data model and workflow documents.
7. Commit and push the feature branch, open a PR to `cloudfare-staging`, and wait for required review/checks before merging. Follow the documented Worker/Clinic migration deployment, then deploy the staging frontend only after backend verification.

## Verification

- Passed: `npm run typecheck` for clinic-web and platform-worker.
- Passed: `npm run lint` with no warnings.
- Passed: `npm test` for platform-worker (54 files / 482 tests) and clinic-web (34 files / 107 tests), plus 6 Work Entry Browser Edition tests.
- Passed: Browser Edition build — `node build.mjs --apps=workentry,patients`; existing non-fatal sourcemap and `use client` warnings remain.
- Passed: `npm run build:staging`; generated 107 allowlisted Browser Edition files for Firebase project `dental-managemetn-staging`.
- Passed: in-memory SQLite migration smoke test for Clinic migrations 0001–0021; schema versions 19–21 were present and `PRAGMA foreign_key_check` returned no violations. No live D1 database was changed.
- Passed: `git diff --check`.
- Browser Edition package test command discovered 0 tests; this is not counted as test coverage. No authenticated staging flow has been run yet.

### Code review follow-up — 2026-11-14

- Fixed a concurrent account-update receipt/audit race by binding follow-up writes to the request ID stored by that exact row update.
- Prevented correcting a zero-amount, accountless discount entry into a positive cash receipt; the clinic must void the discount entry and record the receipt through Finance with its receiving account.
- Added all seven protected money-account and transfer routes to the Worker authentication matrix.
- Passed after the follow-up edits: Worker typecheck; focused auth matrix (157 tests); full Worker suite (54 files / 489 tests); `git diff --check`; in-memory application of all 21 Clinic migrations, including `last_update_request_id`, with no foreign-key violations. No live D1 database was changed.

### Finance launch follow-up — 2026-11-14

- Diagnosed the staging launch failure: the committed generated Finance script was 1,110,518 bytes, above the trusted app loader's 1,048,576-byte maximum. The deployed HTML, script, and manifest checksums matched; the app was rejected by the loader's size bound before startup.
- Rebuilt Finance with the package's locked Vite 8.3.5 dependencies. The canonical generated script is 520,633 bytes, below the existing loader limit; refreshed the generated entry, script, stylesheet, and manifest hashes.
- Added a Finance build-time size guard at the same 1,048,576-byte limit so oversized output fails during packaging.
- `npm ci` and `npm run build` completed successfully. Vite emitted existing non-fatal `use client` module-directive warnings. Staging deployment and authenticated clinic-owner launch acceptance have not yet been run.

### Finance read-failure postmortem — 2026-11-14

- Confirmed the Money Accounts API's `GET /v1/clinic/money-accounts` failure was a Worker-side D1 SQL error, not a missing migration or malformed browser request. The balance query combined six source and transfer `SELECT` branches; staging D1 returned `too many terms in compound SELECT` and the controller surfaced it as HTTP 500.
- Checked both active staging Clinic databases read-only: the Finance account and transfer tables and source-link columns were present at Clinic schema version `2026.11.14.21`. No migration or tenant data repair is needed. The fix separates four source branches and two transfer branches into two queries and merges them in deterministic date/recorded-time/ID order.
- General Expenses used `Promise.all` for its expense rows and account choices. The account 500 therefore hid expenses even when the expense endpoint succeeded. The fix tracks these requests independently, keeps the expense list available, and shows an account-specific warning when account choices fail.
- Salary history has a nullable `money_account_id` by design so pre-account payouts remain unchanged. Its Worker response and TypeScript type allow `null`, but the browser response validator required a UUID, so it rejected the entire list. The fix accepts `null`; existing entries continue to display as unassigned.
- The shared Finance HTTP error helper used the uncertain-save message for read failures as well as writes. The fix gives failed reads a load error and preserves the uncertain-result message for write commands.
- No live data was changed. No schema migration is planned; the repair is in the Worker query and Finance reader behavior.

### Read-failure fix verification — 2026-11-14

- Passed: Worker typecheck and full Worker suite (55 files / 490 tests), including a regression test that asserts the two D1-safe query shapes and deterministic merged movement ordering.
- Passed: Finance package typecheck and build using its package lock (Vite 8.3.5); generated bundle is 521,203 bytes, below the 1,048,576-byte loader limit.
- Passed: staging Browser Edition build (107 allowlisted files), Clinic Web typecheck/tests (34 files / 107 tests plus 6 package tests), and `git diff --check`.
- Passed: both movement SQL statements execute against an in-memory Clinic database after applying migrations 0001–0021, and against both active staging Clinic D1s using aggregate-only wrappers. The live reads did not return transaction contents. Staging schemas are verified at `2026.11.14.21`.
- Passed: local staging-flavor host on port 3005 serves the app, Finance HTML/JS, and proxied `/health`; the health response identifies `cloudfare-staging`.
- Passed after deployment: Worker health and hosted Finance entry/script/style return HTTP 200; hosted asset hashes match the Finance manifest. The script is 521,203 bytes.
- No tenant financial or account records were written. Authenticated staging Finance acceptance remains pending.

## Delivery record

- Code status: Implemented, locally verified, committed, pushed, merged, and deployed to staging
- Commits: `4405de4` — `feat(DEN-0033): add phase 1 finance accounts and sales`; `b322e41` — `fix(DEN-0033): harden account update and payment correction`; `aad9582` — `test(DEN-0033): cover finance auth routes`
- Pull request: [#89](https://github.com/Business-It-Partners/dental-saas/pull/89), merged to `cloudfare-staging` as `2f05bc7`
- Worker and Clinic schema deployment: [workflow #43614415383](https://github.com/Business-It-Partners/dental-saas/actions/runs/43614415383) succeeded, including source checks, Control D1 migrations, Clinic schema upgrades, and Worker deployment.
- Frontend deployment: [workflow #43614550017](https://github.com/Business-It-Partners/dental-saas/actions/runs/43614550017) succeeded. The staging API health route returned HTTP 200; the Firebase Hosting root returned HTTP 200 and rendered the app. Clinic-owner Finance workflow acceptance remains pending because the available browser session opened the doctor Care workspace.
- Finance launch fix: [PR #91](https://github.com/Business-It-Partners/dental-saas/pull/91), merged to `cloudfare-staging` as `08f531d`. Frontend workflow [#43618038242](https://github.com/Business-It-Partners/dental-saas/actions/runs/43618038242) succeeded. The deployed Finance HTML, JS, and CSS return HTTP 200 and match the local manifest SHA-256 values; the JS is 520,633 bytes. The staging root returns HTTP 200. The user waived independent review for this PR. Clinic-owner launch acceptance remains pending because the available session is signed into the doctor Care workspace.
- Finance read-failure fix: [PR #93](https://github.com/Business-It-Partners/dental-saas/pull/93), merged as `dc7b180`. Worker and Clinic schema workflow [#43624495876](https://github.com/Business-It-Partners/dental-saas/actions/runs/43624495876) and frontend workflow [#43624615193](https://github.com/Business-It-Partners/dental-saas/actions/runs/43624615193) succeeded. Both revised movement queries executed against both active staging Clinic D1s with aggregate-only reads. The hosted Finance HTML, JS, and CSS return HTTP 200 and match the manifest; the script is 521,203 bytes. Authenticated clinic-owner acceptance remains pending because the available browser session is signed into the doctor Care workspace.
- Production: Out of scope; not deployed

## Status history

- 2026-11-12 — Ready: user approved implementation of Phase 1 Finance work and requested local-only development, with no push or deployment.
- 2026-11-12 — In Progress: implementation started in `dental-saas-reconcile`; no push, merge, or deployment authorized.
- 2026-11-12 — Verification: Phase 1 code and local builds are ready for acceptance review; no local or remote migration was applied, and no push, merge, or deployment occurred.
- 2026-11-14 — Local verification: typecheck, lint, relevant test suites, staging-flavor build, migration smoke test, and whitespace check passed. Feature branch was synced with latest `cloudfare-staging`; staging delivery is now authorized and pending commit/PR review. Production remains out of scope.
- 2026-11-14 — Delivery: commit `4405de4` was pushed and [PR #89](https://github.com/Business-It-Partners/dental-saas/pull/89) opened against `cloudfare-staging`. No review or CI checks are reported yet; merge and staging rollout remain pending.
- 2026-11-14 — Review follow-up: account-update race and discount-only correction edge case fixed; Worker auth matrix updated and focused/full Worker checks plus in-memory Clinic migration verification passed. Latest follow-up commits pushed to PR #89; review/checks and staging rollout remain pending.
- 2026-11-14 — Staging release: user waived independent review for this PR. PR #89 merged as `2f05bc7`; Worker and Clinic schema workflow #43614415383 and frontend workflow #43614550017 succeeded. Staging API health and frontend root returned HTTP 200. Clinic-owner Finance acceptance remains pending.
- 2026-11-14 — Finance launch follow-up: staging Finance failed before startup because the checked-in generated bundle exceeded the loader budget. Rebuilt the package from locked dependencies (520,633-byte script) and added a matching build guard. [PR #91](https://github.com/Business-It-Partners/dental-saas/pull/91) is open; the user waived independent review for this PR. Merge, staging frontend deployment, and clinic-owner launch acceptance remain pending. No remote deployment has occurred for this fix.
- 2026-11-14 — Finance launch fix deployed: PR #91 merged as `08f531d`; staging frontend workflow #43618038242 succeeded. Remote Finance HTML, script, and stylesheet returned HTTP 200 with hashes matching the generated manifest; the script remains below the loader limit. Clinic-owner Finance launch acceptance is still pending.
- 2026-11-14 — Finance read-failure fix deployed: PR #93 merged as `dc7b180`; Worker workflow #43624495876 and frontend workflow #43624615193 succeeded. Both repaired queries passed aggregate-only reads on both active staging Clinic D1s; hosted Finance assets and API health returned HTTP 200. Finance owner-flow acceptance remains pending.

## Remaining work

- Perform read-only authenticated acceptance using a clinic-owner session; confirm Finance opens and check account setup, statements/balances, receipts, expenses, salary/supplier payments, transfers, and product sales.
- Update acceptance checkboxes and move the ticket to done only after clinic-owner Finance acceptance is recorded. Keep production untouched.
