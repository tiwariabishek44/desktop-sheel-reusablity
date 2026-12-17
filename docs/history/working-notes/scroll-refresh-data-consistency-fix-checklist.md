# Scroll, Refresh, and Data Consistency Fix Checklist

**Status:** implementation complete; authenticated desktop acceptance pending

**Target:** `cloudfare-staging` only

**Worktree:** `dental-saas-scroll-refresh`

**Branch:** `codex/dental-scroll-refresh`

**Date:** 2026-10-02

## 1. Objective

Fix the clinic UI problems observed during the first real clinic onboarding:

- pages, especially Work Entry, can remain unable to scroll after modal-based workflows;
- top-level navigation can retain an inappropriate scroll position from the previous page;
- lab orders created in Work Entry do not appear immediately in Lab Tracker;
- loading overlays and top snackbars can imply that fresh data was fetched when the page is still displaying an old in-memory snapshot; and
- users do not have a consistent page-level Refresh action when they need to request current server state explicitly.

The primary goal is automatic correctness. The Refresh button is an additional recovery and confidence control, not a substitute for correct cache invalidation and revalidation.

## 2. Confirmed causes

### 2.1 Competing body scroll locks

The shared clinic modal, Work Entry canal drawer, Nepali date picker, and a Follow-ups dialog directly mutate `document.body.style.overflow`. Each component independently saves and restores a previous value.

Nested components can therefore restore values in the wrong order and leave the body at `overflow: hidden` after the visible overlay has closed. The application remains responsive, but the document cannot scroll.

Relevant implementation areas:

- `apps/clinic-web/src/shared/ui/ClinicModal.tsx`
- `apps/clinic-web/src/shared/dates/NepaliDatePicker.tsx`
- `apps/clinic-web/src/features/work-entry/components/CanalDrawer.tsx`
- `apps/clinic-web/src/features/follow-ups/components/FollowUpsView.tsx`

### 2.2 Scroll position is preserved across full workspace navigation

The shared route writer uses `{ scroll: false }` for both small query-state changes and navigation between full clinic workspaces. Moving from a long Work Entry page to another workspace can therefore retain the previous vertical position.

Relevant implementation areas:

- `apps/clinic-web/src/shell/ClinicWorkspace.tsx`
- `apps/clinic-web/src/shell/routing/useClinicRouteState.ts`

### 2.3 Lab Tracker owns a stale in-memory snapshot

`ClinicCareViews` loads lab orders during authentication/role initialization. The loading effect depends on the role, not the active clinic area. Moving between Work Entry and Lab Tracker keeps the same parent component and does not reload lab orders.

Work Entry creates lab orders through `/v1/work-entry/commit`, then refreshes only its own case and ledger. It does not update or invalidate `ClinicCareViews.labOrderRows`. A full browser refresh remounts the parent, calls `/v1/lab-orders`, and finally exposes the already-persisted row.

Relevant implementation areas:

- `apps/clinic-web/src/features/clinical-care/ClinicCareWorkspace.tsx`
- `apps/clinic-web/src/features/work-entry/WorkEntryWorkspace.tsx`
- `apps/clinic-web/src/features/work-entry/api.ts`
- `apps/clinic-web/src/features/labs/api.ts`
- `apps/clinic-web/src/features/labs/components/LabTrackerView.tsx`

### 2.4 Loading feedback is not consistently coupled to real work

Top-level navigation immediately displays a progress overlay. When the destination already reports `busy: false`, the overlay is removed using minimum/fallback timers even when no destination data request occurred.

Lab Tracker currently renders its order table with `loading={false}` while its parent may display a navigation-level loading message. The result is visible activity without a guaranteed revalidation request.

Relevant implementation areas:

- `apps/clinic-web/src/shared/ui/ClinicLoadingOverlay.tsx`
- `apps/clinic-web/src/shared/ui/ClinicSnackbar.tsx`
- `apps/clinic-web/src/shared/ui/SnackbarProvider.tsx`
- `apps/clinic-web/src/shell/ClinicWorkspace.tsx`
- `apps/clinic-web/src/features/clinical-care/ClinicCareWorkspace.tsx`
- `apps/clinic-web/src/features/labs/components/LabTrackerView.tsx`

## 3. Implementation checklist

### Phase A — Establish regression coverage

- [ ] Add a frontend test harness capable of rendering client components and exercising effects.
- [ ] Add a regression test proving a single `ClinicModal` locks body scrolling while open and restores it when closed.
- [ ] Add a regression test for a nested date picker inside a clinic modal.
- [ ] Add a regression test for opening and closing the Work Entry canal drawer.
- [ ] Add a regression test for closing a parent modal while its nested date picker is still open.
- [ ] Add a regression test for unmounting a locked overlay during route/workspace navigation.
- [x] Add a regression test proving the final body overflow is restored after nested and out-of-order lock cleanup.
- [x] Add a cross-feature boundary test proving a Work Entry commit containing lab items reloads shared Lab Tracker state without turning a failed read-back into a failed write.
- [ ] Add a loading-feedback test proving Lab Tracker does not claim to fetch current data without invoking its reload operation.

### Phase B — Replace direct scroll mutations

- [x] Introduce one shared body-scroll-lock utility or hook.
- [x] Make the lock nesting-safe using unique lock ownership or reference counting.
- [x] Capture the original body overflow only when the first lock is acquired.
- [x] Restore the original value only after the final active lock is released.
- [x] Make acquisition and cleanup safe under React development/Strict Mode effect replay.
- [x] Use the shared lock in `ClinicModal`.
- [x] Use the shared lock in `NepaliDatePicker`.
- [x] Remove the duplicate body lock from `CanalDrawer`; its shared modal shell owns the lock.
- [x] Replace the custom Follow-ups dialog mutation with the shared lock or shared modal.
- [x] Confirm no feature directly writes `document.body.style.overflow` outside the shared utility.
- [ ] Confirm focus restoration and Escape handling still work after the change.
- [ ] Confirm the modal backdrop remains vertically scrollable when the modal is taller than the viewport.

### Phase C — Correct route-level scroll behavior

- [x] Separate full-workspace navigation from same-workspace query/detail updates.
- [x] Reset to the clinic workspace content header when the user selects a different top-level workspace.
- [x] Preserve scroll position for filters, pagination, tabs, and detail query changes where appropriate.
- [x] Define browser Back/Forward behavior for both workspace and detail navigation through the existing push/replace route contract.
- [ ] Verify navigating from deep Work Entry to Lab Tracker opens at the intended top position.
- [ ] Verify returning from a detail view does not cause an unnecessary jump.

### Phase D — Give lab data one explicit reload path

- [x] Extract a stable `reloadLabOrders()` callback in the clinic-care data owner.
- [x] Make the callback own loading, error, authentication, and stale-response handling.
- [x] Prevent an older request from overwriting a newer successful response.
- [x] Keep existing rows visible during background revalidation.
- [x] Show an initial empty/loading state only when no usable rows have been loaded yet.
- [x] Clear a previous lab load error after a successful reload.
- [x] Reuse the same reload callback for initial load, area-entry revalidation, mutation invalidation, and manual Refresh.

### Phase E — Synchronize Work Entry and Lab Tracker

- [x] Add a clear invalidation/data-change boundary between `WorkEntryWorkspace` and the clinic-care lab-order owner.
- [x] After a successful Work Entry commit containing lab orders, update or revalidate Lab Tracker state.
- [x] Do not report Work Entry success until the lab-order consistency step has a defined outcome.
- [x] If the clinical commit succeeds but revalidation fails, report that the work was saved and that Lab Tracker could not be refreshed.
- [x] Do not retry the clinical commit merely because the follow-up reload failed.
- [x] Preserve idempotency keys and existing Worker command-receipt behavior.
- [x] Ensure a repeated revalidation cannot duplicate rows in the UI.
- [x] Ensure Lab Tracker displays rows created from its own Add Lab Items modal immediately.
- [x] Ensure Patient Record lab views receive the same updated shared state.
- [x] Ensure switching between Work Entry and Lab Tracker replaces rather than accumulates snapshots.

### Phase F — Revalidate on meaningful page entry

- [x] Revalidate lab orders when Lab Tracker becomes active if its data may be stale.
- [x] Use and document the freshness policy: always revalidate when Lab Tracker becomes active after its initial load.
- [x] Avoid reloading lab orders for unrelated query changes such as table pagination or a status filter.
- [x] Prevent concurrent manual refreshes and ignore stale request results.
- [x] Keep route navigation responsive while background revalidation runs.
- [x] Use the existing authenticated Worker list endpoint for read-back after commit.

### Phase G — Add the consistent Refresh action

- [x] Add a shared page-level Refresh action in the top-right content action area below the navigation bar.
- [x] Give the active page a way to register its real async reload handler.
- [x] Do not implement the normal Refresh action using `window.location.reload()`.
- [x] Disable only the Refresh action while its request is in flight.
- [x] Prevent concurrent duplicate refreshes for the same page.
- [x] Show a compact refreshing state without replacing an already-visible table with skeleton rows.
- [x] Show success only after fresh server data has been reconciled.
- [x] Show an actionable error while preserving the last successfully loaded data.
- [x] Make the action keyboard accessible and give it an accurate accessible label.
- [x] Omit “Last updated” for now; success feedback confirms completion without adding stale timestamp state.
- [x] Register Lab Tracker and the Work Entry list with the shared contract.
- [x] For pages without a reload handler, hide the action rather than pretending to refresh.

### Phase H — Make loading feedback truthful and consistent

- [x] Tie page loading state to actual request promises instead of navigation timers alone.
- [x] Distinguish initial page loading, background refresh, row mutation, and blocking clinical commit.
- [x] Reserve full-page/table skeletons for pages that do not yet have usable data.
- [x] Keep existing data visible during background refresh.
- [x] Use the top snackbar for Refresh progress and success/error outcomes.
- [ ] Ensure every loading snackbar is replaced by success/error or explicitly dismissed when its operation settles.
- [ ] Remove loading messages from local-only form controls that do not persist immediately.
- [x] Ensure navigation to an already-current page does not display a false loading state.
- [x] Ensure the loading overlay cannot remain visible after a failed or cancelled request.
- [x] Respect reduced-motion behavior for the new Refresh spinner.

### Phase I — Audit other pages for the same patterns

- [x] Search again for direct body/document overflow mutations after the scroll-lock migration.
- [ ] Audit Appointments for unnecessary collection reloads after optimistic row updates.
- [ ] Audit Follow-ups for loading snackbar completion and scroll restoration.
- [ ] Audit Calendar task mutations for targeted reconciliation rather than full list flashing.
- [ ] Audit Patient Record subviews for stale parent-owned collections.
- [ ] Audit supplier/product active-state mutations for unnecessary full-directory reloads.
- [ ] Audit all `useClinicPageLoading` reporters for stable dependencies and real busy signals.
- [ ] Audit every top-level page for a safe and meaningful manual reload handler.

## 4. Verification matrix

### Automated checks

- [x] Frontend regression tests pass (14/14).
- [x] Existing route-state tests pass.
- [x] Frontend TypeScript check passes.
- [x] Frontend lint passes with zero warnings.
- [x] Worker tests pass (289/289); no Worker contract change was required.
- [x] Local-flavour production build passes.
- [x] Staging-flavour production build passes.

### Browser checks — desktop

- [ ] Open and close every Work Entry modal, then scroll from page top to bottom.
- [ ] Open a Nepali date picker inside a modal, close only the picker, and verify the underlying modal remains locked correctly.
- [ ] Close the outer modal while the date picker is open and verify scrolling is restored afterward.
- [ ] Open and close the canal drawer repeatedly and verify body overflow is restored every time.
- [ ] Navigate away while a permitted overlay is open and verify no invisible lock survives.
- [ ] Navigate from the bottom of Work Entry to Lab Tracker and verify the destination begins at its header.
- [ ] Create a lab item in Work Entry and immediately open Lab Tracker; verify the row is visible without reloading the website.
- [ ] Keep Lab Tracker open in another tab/session, create a lab item elsewhere, use Refresh, and verify it appears.
- [ ] Force a lab reload failure and verify old data remains visible with a clear error.
- [ ] Verify a successful background refresh does not flash the whole table or reset filters unnecessarily.
- [ ] Verify the loading indicator corresponds to a visible network request.

### Staging acceptance

- [ ] Test with separate real staging clinic users where role access permits the workflow.
- [ ] Use a synthetic patient/case; do not use real patient data for acceptance.
- [ ] Capture the Work Entry commit request and confirm it succeeds once.
- [ ] Confirm Lab Tracker performs its revalidation request and displays the new row.
- [ ] Confirm a full website refresh is no longer required.
- [ ] Confirm no cross-tenant or production environment is touched.

## 5. Completion criteria

This work is complete only when all of the following are true:

- [ ] No supported modal/drawer/date-picker sequence leaves the clinic page unable to scroll.
- [ ] Top-level navigation uses an intentional scroll-position policy.
- [ ] A lab item committed in Work Entry appears in Lab Tracker without a full browser refresh.
- [ ] Lab Tracker automatically revalidates at the correct lifecycle boundary.
- [ ] The user has a consistent page-level Refresh action backed by a real page reload function.
- [ ] Loading feedback reflects actual initial loads, refreshes, and mutations.
- [ ] Existing usable data remains visible during background refresh.
- [ ] Errors explain whether a write failed or only the follow-up refresh failed.
- [ ] Automated regression coverage exists for the confirmed scroll and stale-lab failures.
- [ ] Desktop, local, and authenticated staging acceptance checks pass.

## 6. Non-goals

- Production branch work or production deployment.
- A general redesign of Work Entry, Lab Tracker, or the clinic navigation.
- Mobile or narrow-viewport verification; this milestone is desktop-only.
- Replacing Firebase Authentication, Cloudflare Worker, D1, or R2.
- Introducing a refresh button as a workaround while leaving automatic invalidation broken.
- Reloading the entire website after routine writes or navigation.
- Changing clinical, finance, lab-status, or role-access business rules beyond what is necessary for correct data visibility.

## 7. Implementation order

1. Add regression tests for nested scroll locks and stale Lab Tracker data.
2. Implement the shared nesting-safe body scroll lock and migrate every direct caller.
3. Separate top-level scroll reset from same-page query navigation.
4. Extract the canonical lab-order reload operation.
5. Connect Work Entry commit success to lab-order invalidation/revalidation.
6. Revalidate Lab Tracker on meaningful entry.
7. Add the shared page-level Refresh action.
8. Align loading overlay, background refresh, and snackbar semantics.
9. Audit adjacent pages for the same patterns.
10. Run automated, local browser, and authenticated staging acceptance checks.
