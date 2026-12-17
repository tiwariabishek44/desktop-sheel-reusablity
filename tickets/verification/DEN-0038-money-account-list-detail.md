# DEN-0038 — Split Money Accounts list and account detail

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-15 |
| Updated | 2026-11-15 |

## Problem

The Money Accounts screen currently shows the account list and one selected
account's statement together on a single page. The statement selector sits
below the list, so the screen combines two different jobs and does not follow
the Supplier List module's list-then-detail navigation pattern.

## Desired outcome

Clinic users see a clear Money Accounts list with each account's current
balance. Opening an account takes them to a dedicated detail page for that
account, where they can review its opening balance and transaction statement.
The interaction follows the existing Supplier List detail pattern.

## Scope

- Keep the Money Accounts main page focused on the account list, account
  balances, total balance, and account-level actions.
- Add a per-account Detail action that opens a dedicated account detail view.
- Show the selected account's opening/current balances and its source-linked
  movement statement in the detail view; remove the account selector and
  statement section from the list view.
- Use Finance history state for the selected account so the window/browser Back
  control returns to the list, matching Supplier Detail; do not add a second
  in-page Back button.
- Match Supplier Detail's clean hierarchy with shared summary tiles and omit
  explanatory helper text from the account detail page.
- Preserve account creation/editing, transfer creation, transfer voiding,
  existing Worker APIs, authorization, and calculated balance behavior.
- Keep loading, unavailable, and empty states clear on both views.

## Out of scope

- Changes to the money-account data model, Worker API, D1 schema, or balance
  calculation rules.
- Changes to payment method or account-selection fields in other Finance forms.
- Changes to the Supplier List workflow or Finance Overview.
- Staging deployment or production deployment.

## Acceptance criteria

- [ ] Money Accounts list shows accounts, opening/current balances, status,
  total balance, and existing account actions without an embedded statement.
- [ ] Choosing an account's Detail action opens its dedicated statement view.
- [x] The detail view identifies the account and shows the opening balance/date,
  current balance, and its dated inflows, outflows, and transfer movements with
  running balances and existing transfer-void behavior. Movements appear
  newest first by effective date; recorded time breaks ties on the same date.
- [ ] The window/browser Back control returns from detail to the list and keeps
  the selected account ID only in allowed route state; no duplicate in-page
  Back button is shown.
- [ ] The detail page follows Supplier Detail styling with shared summary
  tiles and no explanatory helper copy beneath the account heading.
- [ ] Missing accounts, read errors, loading, and empty statements are handled
  without showing stale statement data from another account.
- [ ] Existing account writes, transfer behavior, Worker permissions, and
  statement API contracts remain unchanged.
- [ ] Finance frontend typecheck and package build complete successfully; the
  generated Finance script remains within the trusted loader size limit.

## Impact and dependencies

- Frontend: Browser Edition Finance `money-accounts` view/workspace and Finance
  internal history state in `main.tsx`.
- Backend/API: no changes; uses existing account-list and account-statement
  endpoints.
- Data/migrations: none.
- Authorization/security: retain current Finance capability checks and
  shell-owned history validation; do not put financial data in route state.
- Operations/deployment: PR #98 targets `cloudfare-staging`; no Worker,
  frontend, or database deployment is included. The frontend release workflow
  is manual, and the Worker deploy workflow does not match this frontend-only
  PR.
- Documentation: this ticket records the workflow change; no durable API or
  data-model documentation change is needed.
- Dependencies or decisions: use the Supplier List list/detail interaction;
  ticket number DEN-0038 was supplied and authorized directly by the user.

## Implementation plan

1. Add a typed `money-account-detail` Finance history state and guarded open,
   close, and missing-account handlers following supplier detail navigation.
2. Refactor Money Accounts into a list view and an account-specific detail
   view, reusing the existing list and statement APIs.
3. Keep account creation/editing and transfer creation on the list view; retain
   transfer voiding beside transfer movements in the detail view.
4. Update the Finance source package and generated Browser Edition artifact.
5. Match the detail page to Supplier Detail and review the diff.
6. Build the Finance package and staging flavor, then record verification.

## Verification

- `npm run typecheck` in the Finance package — passed after rebasing on the
  latest `cloudfare-staging` source.
- `npm run build` in the Finance package — passed after rebase (530,345 JS
  bytes; existing `use client` bundler warnings only).
- `npm run build:staging` in `apps/clinic-web` — passed; built 107 allowlisted
  Browser Edition files for the staging Firebase project.
- Newest-first movement ordering sorts a copy of the API result by effective
  date descending, recorded time descending, then movement ID descending.
- Finance typecheck and build passed after the sort change (530,495 JS bytes;
  existing `use client` bundler warnings only); `git diff --check` passed.
- Local staging server on `http://localhost:3003` — home, Finance HTML, and
  Finance JS returned HTTP 200.
- Authenticated visual acceptance after reloading the account page remains
  pending; the signed-in Firefox session is not available to the local preview.

## Delivery record

- Code status: Implemented locally; PR open; authenticated visual acceptance
  remains pending
- Commits: `a9ef41a` (rebased from local commit `7285978`)
- Pull request: [#98](https://github.com/Business-It-Partners/dental-saas/pull/98)
  — open against `cloudfare-staging`
- Staging: Local staging-flavor build only; no remote deployment
- Production: Not requested / Not deployed

## Status history

- 2026-11-15 — Proposed: recorded the requested Money Accounts list/detail
  change as DEN-0038 using the user-supplied ticket number. Implementation was
  not requested.
- 2026-11-15 — Ready: user authorized implementation and requested a local
  staging-flavor preview, with no push or deployment.
- 2026-11-15 — In Progress: implementation started in the isolated
  `feature/DEN-0038-money-account-list-detail` worktree.
- 2026-11-15 — Scope refinement: remove the redundant page-level Back button
  and helper copy, use the window history control, and align detail summary
  tiles with Supplier Detail per user feedback.
- 2026-11-15 — Verification: Finance typecheck/build and staging-flavor build
  passed; local preview is available on port 3003. Authenticated visual
  acceptance remains pending.
- 2026-11-15 — User authorized committing, pushing, and merging current work
  to `cloudfare-staging`, with deployment explicitly excluded. This frontend-only
  ticket was rebased on the latest staging branch and opened as PR #98; its
  merge does not trigger the Worker deploy workflow.

## Remaining work

- Reload the signed-in Finance page at `http://localhost:3003` to confirm the
  updated account detail layout and window Back behavior; then mark the
  remaining applicable acceptance criteria and ticket status accordingly.
