# Dental SaaS comprehensive testing execution report

**Report date:** 2026-09-29
**Branch tested:** `cloudfare-staging`
**Repository:** `/home/master-x/Desktop/fewa_demo/linux/dental-saas`
**Report type:** Point-in-time execution evidence and release-readiness assessment
**Overall result:** **PASS for all safely executable local, staging API, and authenticated browser acceptance; conditional release-ready with documented residual risks**

This report explains what was inspected, what was implemented, what was run,
what passed, what failed, what was corrected during testing, and what still
requires attention. It contains no password, Firebase token, authorization
header, production endpoint, or other secret.

The living test inventory and contract remain in
`workign-approach-informatio/dental-saas-testing-system.md`. This document is
the detailed execution record for the 2026-09-29 campaign and should not be
used to replace the living inventory.

---

## 0. Final campaign verdict and current evidence

This section is the final authority for the campaign. Sections 1–17 retain the
earlier execution chronology and defect-discovery evidence; any interim
`PARTIAL FAIL`, undeployed-route, or no-browser statement there is historical
and is superseded by this section.

### 0.1 Final release conclusion

The current staging clinic application is **conditionally release-ready** for
the implemented clinic scope. All safely executable checks completed green:

- frontend typecheck and zero-warning lint;
- Worker typecheck;
- 25/25 Vitest files and 251/251 tests;
- local-flavour and staging-flavour production builds;
- authenticated read-only staging acceptance: 162 requests;
- authenticated write-mode staging acceptance: 283 requests;
- deployed protected-route parity: 133/133 routes reached the expected
  authentication boundary;
- comprehensive authenticated browser inspection of every enabled clinic
  module and patient subpage;
- post-deployment Work Entry direct-link, refresh, Back and Forward regression;
- no console error in the post-deployment browser retest.

The verdict remains conditional because a second disposable tenant and a
disposable platform-administrator identity were not available, browser-side
API-failure injection was not performed against live staging, and several
declared detail/filter URL parameters are not yet wired by the UI. These are
listed precisely in section 0.10 and are not represented as passing.

### 0.2 Exact commits and deployments

| Item | Commit / run | Result |
| --- | --- | --- |
| Backend baseline tested after route fixes | `02f51a859bbce524cc2946e2e00791a26e095e7f` | PASS |
| Clinic migration alignment | [GitHub Actions run 36531690365](https://github.com/Business-It-Partners/dental-saas/actions/runs/36531690365) | PASS; staging clinic advanced through migration `0013_patient_profile_language.sql` |
| Final test expansion and Work Entry URL-state fix | `45fbab7f0ecb62a8b5cd91ca6d19f9256d3d178e` | PASS and pushed to `cloudfare-staging` |
| Worker deployment for final commit | [GitHub Actions run 36540306309](https://github.com/Business-It-Partners/dental-saas/actions/runs/36540306309) | PASS |
| Frontend deployment for final commit | [GitHub Actions run 36540348561](https://github.com/Business-It-Partners/dental-saas/actions/runs/36540348561) | PASS |

Only the staging Worker and staging Firebase Hosting target were deployed. No
production endpoint or external configuration was changed.

### 0.3 Exact local execution evidence

| Command | Final result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS, zero warnings |
| `npm --prefix apps/platform-worker run check` | PASS |
| `npm --prefix apps/platform-worker test -- --run test/route-state/clinicRouteState.test.ts` | PASS, 4/4 |
| `npm run test:local` | PASS: typecheck, lint, Worker check, 25 files / 251 tests, local production build |
| `npm run build:staging` | PASS: compiled, typechecked, generated/exported all static pages |
| `git diff --check` before the scoped commit | PASS |

One focused command initially used the repository-relative path after
`npm --prefix apps/platform-worker`, so Vitest reported “No test files found.” This was
a command invocation defect, not an application/test failure; it was rerun as
`test/route-state/clinicRouteState.test.ts` and passed 4/4.

### 0.4 Staging API execution evidence

**Staging API origin tested:**
`https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev`

| Suite | Result | Evidence |
| --- | --- | --- |
| Read-only authenticated acceptance | PASS | 162 requests; health, Firebase session, missing/invalid auth, validation, collection/read-model reads, and 133-route dispatch sweep |
| Write-enabled authenticated acceptance | PASS | 283 requests; every enabled API family exercised with success and expected-failure assertions |
| Protected-route parity | PASS | 133/133 deployed protected method/path shapes reached the expected auth boundary |
| Previously missing patient profile route | PASS | successful `PUT`, response assertion, and fresh `GET /core` with `preferredLanguage=ne` |
| Previously missing base follow-up route | PASS | successful `PATCH`, followed by fresh patient follow-up read |
| Idempotency | PASS | identical replay returned the original result; changed replay conflicted where applicable |
| Optimistic concurrency | PASS | stale appointment, product, clinic-user and other versioned mutations rejected with 409 |
| Invalid state/validation | PASS | malformed/empty inputs, backwards lab transition and invalid clinical/finance cases rejected |
| Authentication/authorization | PASS within available identities | missing and invalid token 401, clinic token denied platform API, disabled synthetic user denied `/v1/me` |

The original expanded script run failed at patient profile update with 422
because the test payload incorrectly flattened fields instead of nesting them
under `patient`. The application contract was correct. The script was fixed and
the entire 283-request suite then passed.

After the final Worker/frontend deployment, the read-only suite was run once
more and passed all 162 requests with 133/133 route parity. Its first wrapper
invocation aborted locally before any HTTP request because an ad-hoc credential
extraction regular expression was over-escaped; the runtime variables were
empty and the acceptance script correctly failed closed. The corrected
in-memory parser rerun passed and emitted no credential or token.

### 0.5 Page-by-page authenticated browser results

The deployed Firebase-hosted application at
`https://cloudfare-dental-saas-staging.web.app` was tested using the user's
authenticated staging session and real staging data.

| Page/module | Browser result | Persistence / state evidence |
| --- | --- | --- |
| Authentication/workspace bootstrap | PASS for existing authenticated session and refresh hydration | Workspace restored without re-entering credentials; `/v1/me` positive/negative behavior is also covered by curl. Explicit sign-out plus manual fresh sign-in was not repeated; see residual risks. |
| Follow-ups | PASS | Worklist, caught/cancelled outcomes, detail content and empty states rendered from persisted API records. |
| Appointments | PASS with URL-state concern | List and persisted synthetic appointment detail rendered; detail opens in a modal but does not write the declared `appointmentId` URL parameter. |
| Calendar | PASS | Calendar page rendered and reflected appointment/task data; API suite proved create/status/archive persistence. |
| Work Entry: case list/start case | PASS | Case list and selected start-case wizard rendered; case identity remained in the direct URL. |
| Work Entry: in-progress/Recall | PASS after fix | Direct `workTab=recall` rendered “5 Recall”; hard reload stayed on Recall; clicking Work produced `workTab=work`; Back restored Recall and Forward restored Work. |
| Treatment plan/stages/extra work/canal/recall | PASS for persisted rendered evidence | Completed stage, assigned doctor, canal MB 19.5 mm and recall outcomes were visible in the relevant views. API write suite covered the mutations. |
| Patient Directory | PASS with URL-state concern | Directory, search, sorting, pagination and empty result rendered. Search changes UI but is not copied into the declared `search` URL parameter, so refresh loses it. |
| Patient Profile | PASS | Preferred language `ne` persisted through API and profile page reload. |
| Patient Notes | PASS | Synthetic note rendered after independent API read. |
| Clinical Timeline | PASS | Clinical work, doctor and related events rendered. |
| Odontogram | PASS | Persisted odontogram rendered. |
| Periodontal Chart | PASS with label defect | Stored tooth 46 depths rendered; Work Entry displayed “Never charted” while Patient Record correctly displayed the 2026-09-29 last-charted date. |
| Patient Treatment Plan | PASS | Completed copied stage rendered; Back/Forward between plan and ledger restored URL-backed subpages. |
| Patient Lab Records | PASS | Fitted order appeared in both patient Lab view and Lab Tracker. |
| X-ray Imaging | PASS | Empty state correctly rendered because the test image was intentionally withdrawn after its R2 lifecycle verification. |
| Prescriptions | PASS | Issued prescription rendered from persisted data. |
| Patient Follow-ups | PASS | Caught and cancelled records rendered. |
| Billing ledger/payments | PASS with metric-definition concern | Charge, payment, reversal and correction facts rendered with final balance zero. “Total Collected” is gross payment volume and does not net reversal adjustments. |
| Treatment Progress | PASS | Completed treatment stage appeared in the projection. |
| Lab Tracker: orders/suppliers | PASS | Global fitted order and supplier detail rendered; Sent-filter empty state and URL-backed status filter worked. |
| Finance: transaction record | PASS | Patient and supplier payment-derived transactions rendered. |
| Finance: patient payments | PASS | Persisted payment data rendered. |
| Finance: expenses/salary/products/purchases/suppliers/supplier payments | PASS with purchase URL concern | Every enabled subsection loaded. Purchase Detail renders in a modal but does not set the declared `purchaseId` parameter. |
| Staff/detail | PASS | Synthetic clinician and persisted detail route rendered; inactive cleanup was verified by API. |
| Treatment Protocols/detail | PASS | Template and copied patient-plan independence rendered; source deactivation did not corrupt the plan snapshot. |
| Clinic Profile | PASS | Workspace identity/defaults rendered; safe no-op PATCH and replay were verified by API. |
| User Management | PASS for UI/read and API mutation | Add User and Change Password dialogs rendered. API suite created a disposable user, changed password, authenticated it, changed role, rejected stale update, disabled it, then denied its token. Browser did not submit credential/account forms. |
| New Patient | PASS | Intake page rendered and API suite verified patient registration through patient directory/core/plan. |
| Canonical invalid URL | PASS | Invalid tab canonicalized to `?tab=followups`. |
| Practical desktop responsiveness | PASS for tested widths | No blank page, runtime overlay or horizontal failure was observed at tested desktop widths. Mobile was not claimed because the current project has no mobile acceptance contract. |

Loading overlays/skeletons cleared throughout the walkthrough, including pages
that required approximately 5–16 seconds to resolve staging reads. No permanent
loader, blank workspace, runtime error overlay or console error was observed.

### 0.6 Cross-module workflow verdicts

| Workflow | Final result |
| --- | --- |
| Patient registration → directory → patient detail/core | PASS |
| Patient/case → Work Entry → copied treatment plan → completed stage | PASS |
| Completed stage → clinical timeline and Treatment Progress | PASS |
| Completed stage → billing charge and account balance | PASS |
| Patient payment → ledger totals/balance and Finance transaction record | PASS |
| Payment reversal/replacement and charge correction → auditable ledger and zero balance | PASS; gross “Total Collected” UI definition remains a concern |
| Lab order from patient/case → Lab Tracker → status changes → patient Lab view | PASS |
| Lab-service purchase/payment → supplier statement and Finance projection | PASS |
| Follow-up create/contact/reschedule/caught/cancel → global and patient views/timeline | PASS |
| Appointment create/reschedule/cancel → Appointments and date list/Calendar data | PASS |
| Work Entry update → patient treatment plan/timeline | PASS |
| Imaging/R2, prescription, periodontal, odontogram and canal data → patient views | PASS |
| Staff clinician → selectors and clinical/salary attribution | PASS |
| Protocol template change/deactivation → existing copied plan remains unchanged | PASS |
| Clinic profile update/replay → fresh profile read/workspace identity | PASS |
| Clinic user create/password/role/disable → authentication and access denial | PASS |

### 0.7 Security, validation and isolation verdicts

- Missing authentication: PASS (401).
- Invalid token: PASS (401).
- Disabled user: PASS using the disposable synthetic staging identity (403).
- Insufficient platform role: PASS; clinic token denied the platform API.
- Tenant/clinic scoping: PASS locally and through unknown scoped IDs in
  staging. A live known-ID cross-tenant attempt remains blocked by the lack of
  a second disposable tenant.
- Invalid foreign keys and tenant-scoped not-found: PASS in local/service and
  deployed acceptance coverage.
- Duplicate/replayed mutations: PASS.
- Stale optimistic concurrency: PASS.
- Invalid state transitions: PASS.
- Finance correction/void reasons: PASS; reasons are required and stored in
  auditable facts/contracts. No reason was invented for non-finance editing.
- Malformed validation payloads: PASS for route-relevant JSON cases. Explicit
  transport-size exhaustion remains deferred.
- Tokens, passwords and complete sensitive headers were never written to the
  repository or report and were not emitted by the acceptance suite.

### 0.8 Defects and corrections

| Classification | Finding | Action/result |
| --- | --- | --- |
| Environment/schema drift | Staging clinic lacked `preferred_language`; patient core read returned 500. | Ran the existing controlled staging migration workflow; migration 0013 applied; read-only suite passed afterward. |
| Application routing defect | `PUT /v1/patients/:id/profile` and base `PATCH /v1/follow-ups/:id` were absent from deployed top-level dispatch. | Earlier scoped route fixes deployed at `02f51a8`; 133/133 sweep and successful writes passed. |
| Application response defect | Intake response omitted preferred language. | Earlier service fix and regression test deployed; profile persistence passed. |
| Application URL-state defect | In-progress Work Entry Recall reset to Patient Resolution after refresh. | Added URL-backed step callbacks/restoration across `WorkEntryView`, `InProgressWorkEntry` and workspace routing; regression test added; deployed browser retest passed. |
| Test-script defect | Expanded profile payload used the wrong JSON shape. | Script corrected; full 283-request run passed. |
| Test-command defect | Focused Vitest path was prefixed twice. | Corrected invocation; 4/4 passed. |
| UI consistency defect | Work Entry periodontal card says “Never charted” while the patient chart has a persisted date. | Documented; not changed because it requires shared date-summary semantics rather than a test-enabling fix. |
| URL-state gaps | Patient search, purchase detail and appointment detail do not write declared route parameters. | Documented as product defects/remaining work; CRUD/persistence itself passed. |
| Finance definition risk | Ledger “Total Collected” reports gross payments rather than net of reversal adjustments. | Documented for product/accounting decision; source ledger facts and final balance are correct. |

### 0.9 Synthetic data and cleanup

Final complete write run:

```text
run:       acceptance-20260929T074949Z-10688
patient:   791b0786-3299-4f6e-b5dc-eeb4cbcc6fa0
case:      4e48ad41-f131-45b6-b994-9b13fb5c9ed8
lab order: af0fa20b-e997-4460-8f37-1c5fb1eed579
```

The suite deactivated its staff, product, supplier, treatment protocol and
clinic login; finance records were voided/corrected through supported audit
operations; media was withdrawn. Clinical facts and the disabled Firebase
identity remain because no safe delete route exists.

The failed expanded run `acceptance-20260929T074626Z-16071` left one active
synthetic staff member, product and supplier before aborting. A targeted cleanup
identified and deactivated exactly those three records, then confirmed zero
active `Sajilo Dental acceptance-*` staff/products/suppliers remained. No ordinary
clinic record was modified.

### 0.10 Remaining untested areas and exact reasons

1. **Known-ID live cross-tenant denial:** no second disposable tenant/account
   was supplied. Tenant filtering and scoped not-found are covered locally and
   with unknown IDs, but this is not equivalent to a two-tenant penetration
   test.
2. **Platform-admin success operations:** the clinic identity is intentionally
   denied and no disposable platform administrator was supplied. Platform route
   dispatch/auth coverage is green; privileged mutations were not attempted.
3. **Browser sign-out followed by fresh manual credential entry:** sign-out
   would require handing credential entry back to the user. Session hydration,
   Firebase API sign-in and a newly created disposable user's sign-in were
   verified through browser/API evidence, but this exact manual UI loop was not
   repeated.
4. **Browser account/password submissions:** forms were inspected but not
   submitted because credential/account changes require an action-time user
   confirmation in browser control. The complete safe disposable-user workflow
   passed through the authenticated API suite.
5. **Injected browser API failures/conflict UI:** staging was not deliberately
   destabilized and no interception-based browser framework exists in the
   repository. API failure/conflict contracts are automated at Worker and curl
   levels.
6. **Mobile-specific acceptance:** deliberately outside the current project
   contract; practical desktop widths were checked.
7. **Oversized transport/load limits and concurrent replay races:** need an
   isolated performance/security environment to avoid harming shared staging.

### 0.11 Final files changed by this completion phase

- `app/features/legacy-clinic/legacy/ui/components/CaseEntryView.tsx`
- `app/features/legacy-clinic/legacy/ui/components/WorkEntryView.tsx`
- `app/features/work-entry/InProgressWorkEntry.tsx`
- `app/features/work-entry/WorkEntryWorkspace.tsx`
- `app/features/work-entry/workEntryRouteState.ts`
- `apps/platform-worker/test/route-state/clinicRouteState.test.ts`
- `scripts/staging-api-acceptance.sh`
- `workign-approach-informatio/dental-saas-testing-system.md`
- `workign-approach-informatio/dental-saas-testing-execution-report-2026-09-29.md`

Unrelated modified flavour files and untracked archive directories were never
staged, committed, reset, deleted or overwritten.

### 0.12 Final Git-state contract

After the scoped documentation commit, task-owned tracked files are clean and
the branch is pushed to `origin/cloudfare-staging`. The intentionally preserved
working-tree entries are:

```text
 M flavours/local.env
 M flavours/staging.env
?? _archive/
?? architecture-docs-archive/
?? archive/
```

Those entries are user-owned/unrelated and remain uncommitted.

---

## 1. Interim conclusion before final staging alignment (historical)

> Superseded by section 0. This section preserves the exact earlier failure
> state that led to the migration, routing and deployment corrections.

The current dental SaaS has a substantial automated testing foundation and the
main clinic workflows were successfully exercised against the real staging API.
The following evidence is green:

- Frontend TypeScript validation.
- Frontend ESLint with zero warnings.
- Cloudflare Worker TypeScript validation.
- 25 automated test files containing 250 passing tests.
- A complete executable inventory of 133 protected Worker endpoint shapes plus
  the public health endpoint.
- Local production build using the local flavour.
- Production build using the staging flavour.
- 29 core staging read-only checks.
- 134 authenticated staging workflow requests covering clinical, finance, R2,
  persistence, conflicts, idempotency, state transitions and cleanup.
- 131 of 133 deployed protected endpoint shapes reaching the correct
  authentication boundary.

The deployed staging Worker is **not fully aligned with the tested local code**.
Two controller operations are implemented and locally routed, but the deployed
Worker still returns `404 not_found`:

1. `PUT /v1/patients/:patientId/profile`
2. `PATCH /v1/follow-ups/:followUpId`

No deployment was attempted because deployment was explicitly outside the
authorized scope. Until the local Worker changes are reviewed and deployed,
the finalized staging acceptance command correctly exits non-zero during its
safe route preflight.

### Release assessment

| Area | Verdict | Meaning |
| --- | --- | --- |
| Local application and Worker | PASS | Types, lint, tests and production build are green. |
| Core staging availability/authentication | PASS | Health, Firebase clinic authentication, missing/invalid token handling and clinic session bootstrap work. |
| Main staging business workflows | PASS | The 134-request authenticated write workflow completed successfully. |
| Staging endpoint parity | PARTIAL FAIL | 131/133 protected routes match; two locally fixed routes are not deployed. |
| Data persistence | PASS for tested operations | Writes were followed by immediate and fresh GET/list reads. |
| Cross-module synchronization | PASS for tested relationships | Clinical, finance, lab, follow-up and projection relationships were verified. |
| Full browser interaction automation | GAP | No browser/component test framework currently exists in the project. |
| Two-tenant live isolation test | GAP | A second disposable tenant/account was not available. |
| Platform-admin success workflows | GAP | No disposable platform-admin identity was used. |

---

## 2. Initial testing rules and safeguards followed

- Work remained in the existing `cloudfare-staging` branch and worktree.
- No new worktree or branch was created.
- No commit, push or deployment was performed during the interim phase. After
  the user explicitly authorized completion and deployment, only the scoped
  commits and staging workflows recorded in section 0.2 were used.
- No Cloudflare or Firebase configuration was changed.
- Existing local flavour-file changes and archive directories were preserved.
- Credentials were read only at runtime from the user-provided attachment.
- Passwords, Firebase ID tokens and authorization headers were never printed or
  written into project files.
- The staging runner refuses any API base URL that does not match the expected
  `cloudfare-staging` Workers hostname.
- Synthetic data used unique `Sajilo Dental acceptance-*` identifiers.
- Mutable suite-owned records were voided, archived or deactivated where the
  application contract supports it.
- Append-only clinical facts were retained and reported rather than deleted or
  modified destructively.

---

## 3. Evidence inspected before implementation

The final inventory was reconciled from code, not documentation alone.

### Frontend and navigation evidence

- Next.js application routes and shell composition.
- `app/lib/clinicRouteState.ts` for enabled tabs and URL-backed state.
- `app/components/shell/ClinicWorkspace.tsx` for workspace selection.
- `app/features/legacy-clinic/LegacyStagingUi.tsx` for implemented operations,
  patient subpages, forms, filters and frontend API calls.
- Firebase browser authentication and clinic session bootstrap.

### Backend evidence

- `apps/platform-worker/src/index.ts` for the real Worker routing surface.
- Every feature controller, service, repository and type contract under
  `apps/platform-worker/src/clinic/`.
- D1 migrations from `0001_clinic_schema.sql` through
  `0013_patient_profile_language.sql`.
- Tenant database binding and clinic-actor resolution.
- R2 private-object flows for staff documents and patient media.
- Wrangler staging bindings and environment selection logic.

### Test and process evidence

- Existing Vitest suites.
- Existing service/controller test conventions.
- Existing acceptance and flavour runner scripts.
- Architecture and working-approach documentation.
- Current Git status, with unrelated user work explicitly preserved.

---

## 4. Testing system implemented

### 4.1 Local orchestrator

`scripts/test-local.sh` now provides one complete local command:

```bash
npm run test:local
```

It runs, in order:

1. frontend TypeScript;
2. frontend ESLint with zero warnings;
3. Worker TypeScript;
4. the complete Worker Vitest suite;
5. the local-flavour Next.js production build.

### 4.2 Executable Worker endpoint inventory

`apps/platform-worker/test/route-contract/workerAuthMatrix.test.ts` contains every
registered protected method/path shape found in the actual Worker dispatch.
For every route it proves that an unauthenticated request reaches the intended
protected handler instead of returning an accidental `404` or `405`.

Coverage:

- Public health endpoint: 1 test.
- Protected clinic and platform endpoint shapes: 133 tests.
- Total tests in the route inventory file: 134.

### 4.3 URL-state coverage

`apps/platform-worker/test/route-state/clinicRouteState.test.ts` verifies:

- invalid or removed tabs canonicalize to Follow-ups;
- only supported non-sensitive parameters survive a refresh;
- patient/detail state does not leak into unrelated modules;
- URL serialization remains stable for refresh and browser history behavior.

### 4.4 Staging curl acceptance suite

`scripts/staging-api-acceptance.sh`:

- derives its API base URL and Firebase public API key from the staging flavour;
- obtains a Firebase ID token without printing it;
- tests positive and negative responses;
- asserts HTTP status codes and important JSON fields;
- exercises all 133 protected endpoint shapes with a safe no-auth dispatch
  probe;
- supports read-only and explicit write modes;
- uses unique idempotency keys and synthetic identifiers;
- verifies uploaded/downloaded private bytes by SHA-256;
- cleans up or deactivates mutable synthetic data;
- reports append-only records which cannot be deleted safely.

Commands:

```bash
npm run test:staging
```

```bash
DENTMITRA_STAGING_MODE=write npm run test:staging
```

The full route sweep is performed before the write phase. This means a future
deployment mismatch will stop write-mode testing before new clinical data is
created.

---

## 5. Exact local execution results

### 5.1 Frontend TypeScript

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASS |

No frontend TypeScript error remained.

### 5.2 Frontend lint

| Command | Result |
| --- | --- |
| `npm run lint` | PASS, zero warnings |

### 5.3 Worker TypeScript

| Command | Result |
| --- | --- |
| `npm --prefix apps/platform-worker run check` | PASS |

### 5.4 Automated tests

| Measurement | Result |
| --- | --- |
| Test files | 25 passed / 25 |
| Tests | 251 passed / 251 in the final run |
| Failed tests | 0 |
| Route inventory tests | 134 passed |
| URL-state tests | 4 passed |

The suite includes service, controller, authentication, validation,
idempotency, finance, patient-care, lab, staff, R2 document, treatment protocol
and read-model tests.

### 5.5 Builds

| Build | Result |
| --- | --- |
| Local-flavour Next.js production build | PASS |
| Staging-flavour Next.js production build | PASS |

The staging build compiled, performed type validation, generated six static
pages and completed export successfully.

---

## 6. Interim API-level page and module results (historical)

The table below records the evidence level for every currently enabled clinic
area. “Staging” means a real authenticated staging request was performed.
“Local” means service/controller/route/validator automation was executed.

| Page or module | Successful evidence | Failure or concern |
| --- | --- | --- |
| Authentication and clinic bootstrap | Health, missing token, invalid token, valid Firebase login, `/v1/me`, tenant/clinic identity and clinic-token platform denial passed. | Disabled-user and expired-token cases are local only; no disposable disabled staging identity was used. |
| Follow-ups | List, create, called, no-answer, reschedule, caught, cancel, patient history and timeline synchronization passed in staging. | Base `PATCH /v1/follow-ups/:id` is fixed locally but deployed staging returns 404. |
| Appointments | Create, reschedule, stale-version conflict, cancel and fresh day-list persistence passed. | Arrived/no-show variants are covered by service contract, not separately mutated in staging. |
| Calendar | Range read, create, complete, stale-version rejection and archive passed. | Browser drag/navigation behavior remains unautomated. |
| New Patient | Intake with copied complaint plan, patient number, core read and treatment-plan read passed. | The created response previously omitted `preferredLanguage`; fixed locally. |
| Work Entry | Case fetch, clinician assignment, fresh read, copied plan, clinical finalization and downstream projections passed. | Every individual cancel/reopen branch was not mutated in shared staging; local dispatch/service coverage exists. |
| Treatment stages and extra work | Planned stage completion and generated charge passed. Extra-work validation exists locally. | A distinct extra-work staging mutation was not retained as a separate scenario. |
| Canal measurements | Eligible protocol, open case and assigned doctor flow passed; session was re-read. | None in tested path. |
| Patient directory and filters | Authenticated patient search and URL-state filtering inventory passed. | Visual pagination/empty/loading states are not browser-automated. |
| Patient profile | Core data persisted and was re-read. | Profile PUT is not deployed and returns 404; local dispatch is fixed. |
| Patient notes | Create and fresh list read passed; timeline was also read. | Withdrawal success path is local-only in this campaign. |
| Clinical timeline | Read after clinical work, note, prescription, lab, follow-up and media activity passed. | Pixel-level ordering/rendering is not browser-tested. |
| Odontogram | Save and fresh GET passed. | Visual tooth-chart interaction is not browser-tested. |
| Periodontal chart | Save and fresh GET passed. | Visual chart editing is not browser-tested. |
| Treatment plan | Copied plan was read before and after source protocol deactivation; historical patient protocol ID remained unchanged. | Browser cancellation dialogs remain manual. |
| Lab records | Patient lab order and global Lab Tracker synchronization passed through sent, received and fitted. Backwards transition returned 409. | No destructive clinical deletion exists; fitted test order remains append-only. |
| X-ray imaging | Intent, PNG upload, finalization, download checksum, active list, withdrawal and removal from active list passed. | Replacement flow has local route coverage but was not separately exercised after withdrawal. |
| Prescriptions | Create with assigned doctor and fresh patient list read passed. | Correction/withdrawal success paths are local-only in this campaign. |
| Patient follow-ups | Patient history reflected caught and cancelled records. | Base edit route remains undeployed. |
| Billing ledger and payments | Treatment charge, payment, replay, reversal, correction, persisted reasons and final zero balance passed. | Cash-refund behavior is not an implemented automatic consequence of ledger reversal and was not invented. |
| Treatment Progress | Fresh projection read after stage completion passed. | Browser sorting/pagination visuals remain unautomated. |
| Lab Tracker | Patient/global views, transitions and invalid regression passed. | Visual filters and empty state are not browser-automated. |
| Lab supplier records | Lab-service purchase, lab-scoped payment, supplier statement and Finance transaction projection passed. | None in tested API relationship. |
| Finance transaction record | Patient payment and supplier payment IDs appeared with the expected transaction kinds. | UI table rendering/filter interaction remains unautomated. |
| Patient payments report | Authenticated report read and patient ledger workflow passed. | UI date/pagination interaction remains unautomated. |
| General expenses | Create, reasoned correction, replacement projection and void passed. | Public list intentionally hides voided facts, so old-row reason is verified through repository/service contract rather than public staging read. |
| Salary payments | Create, reasoned correction, replacement projection and void passed. | Same active-only projection limitation as other finance lists. |
| Products | Create, identical replay, changed replay conflict, purchase usage, deactivate, stale update conflict passed. | None in tested contract. |
| Purchases | Product purchase and lab-service purchase flows, correction and void passed. | None in tested contract. |
| Suppliers | Create, purchase/payment linkage, statement and deactivation passed. | None in tested contract. |
| Supplier payments | General and lab-scoped payments, correction, transaction projection and void passed. | None in tested contract. |
| Staff | Doctor create, private document lifecycle, case selection, canal/Rx/work attribution, salary use and inactivation passed. | UI document preview and responsive layout remain manual. |
| Treatment Protocols | Create, copied plan usage, clinical work and deactivation without historical-plan corruption passed. | Stage reorder UI behavior remains manual. |
| Clinic Profile | Authenticated staging GET and local service/auth coverage passed. | Shared staging profile was intentionally not mutated. |
| User Management | Authenticated staging list and local validation/auth coverage passed. | User creation, disable, role and password mutations need disposable identities. |
| URL-backed detail state | Canonical tab, refresh-safe parameters and cross-area stale-state removal passed locally. | Real browser Back/Forward, draft prompts and focus behavior remain unautomated. |

---

## 7. Interim backend API results before final deployment (historical)

### 7.1 Inventory result

The Worker contains:

- 1 public health endpoint;
- 133 protected clinic/platform method-path shapes.

Local route verification result:

```text
134/134 route inventory tests passed
```

Deployed staging dispatch result:

```text
131/133 protected endpoint shapes reached the expected authentication boundary
2/133 returned unexpected 404 not_found
```

### 7.2 Successful deployed API families

- Clinic session and authentication.
- Staff and private staff documents.
- Products.
- Suppliers and supplier statements.
- Operating expenses.
- Purchases.
- Supplier payments.
- Salary payouts.
- Transaction record.
- Lab orders and patient lab orders.
- Treatment protocols.
- Appointments.
- Calendar tasks.
- Clinic profile reads.
- Clinic user reads.
- Patient intake/search/core/read models.
- Work Entry and clinical finalization.
- Treatment Progress.
- Patient payments and ledger operations.
- Notes, prescriptions, follow-ups and timeline.
- Odontogram, periodontal chart and canal measurements.
- Patient media and private R2 bytes.
- Platform routes correctly protected from a clinic token or missing token.

### 7.3 Previously failed deployed endpoint shapes — resolved

| Endpoint | Expected during no-auth sweep | Actual | Diagnosis |
| --- | --- | --- | --- |
| `PUT /v1/patients/:id/profile` | 401 `clinic_auth_required` | 404 `not_found` | Deployed Worker top-level dispatch does not include `profile`. Controller exists; fixed locally. |
| `PATCH /v1/follow-ups/:id` | 401 `clinic_auth_required` | 404 `not_found` | Deployed Worker top-level dispatch only includes action suffixes. Base edit controller exists; fixed locally. |

These were deployment-parity failures, not authentication failures and not
test-fixture failures. Both are resolved in the final deployment; see sections
0.2, 0.4 and 0.8.

---

## 8. Persistence verification results

For the tested create/update operations, the staging runner followed the same
pattern:

1. perform the mutation;
2. assert the immediate status and response identifier;
3. fetch the record through a GET or list endpoint;
4. perform another independent HTTP request rather than relying on local state;
5. compare important fields or status;
6. verify the relevant downstream read model;
7. keep all access within the authenticated clinic binding.

Persistence passed for:

- staff profile and inactivation;
- staff document active/withdrawn projection;
- products and deactivation;
- suppliers and deactivation;
- finance corrections/replacements and voids;
- appointment reschedule/cancel;
- calendar complete/archive;
- patient core and complaint plan;
- case clinician assignment;
- periodontal chart;
- canal measurement session;
- patient media bytes and status;
- lab order transitions;
- treatment completion and ledger charge;
- payments, reversal and correction;
- treatment progress;
- patient note;
- prescription;
- follow-up transitions;
- timeline;
- odontogram;
- treatment protocol deactivation and historical snapshot preservation.

No persistence mismatch was observed in the final successful workflow.

---

## 9. Cross-module workflow results

### 9.1 Treatment completion to billing and progress

1. A synthetic protocol and patient complaint plan were created.
2. A synthetic doctor was assigned to the open case.
3. The planned treatment stage was finalized.
4. Patient ledger showed an outstanding charge of NPR 1.
5. Treatment Progress was fetched successfully.
6. Patient timeline was fetched successfully.

**Result:** PASS.

### 9.2 Patient payment to ledger and Finance

1. The NPR 1 payment was recorded.
2. The same idempotency key and payload returned the same payment ID.
3. The same key with changed details returned 409 `patient_conflict`.
4. Patient ledger balance became zero.
5. Finance Transaction Record contained that exact payment ID with kind
   `patient_payment`.

**Result:** PASS.

### 9.3 Ledger reversal and charge correction

1. The original payment was reversed with a required reason.
2. Ledger returned to NPR 1 outstanding.
3. Reversal entry exposed the stored reason.
4. A replacement payment was recorded.
5. The original treatment charge received a reasoned NPR 1 correction.
6. Ledger again showed NPR 1 outstanding.
7. Correction entry exposed the stored reason.
8. A final payment settled the balance to zero.

**Result:** PASS.

### 9.4 Lab order to patient, Lab Tracker and Finance

1. A patient/case lab order was created as `sent`.
2. Patient Lab view returned it.
3. It transitioned to `received`, then `fitted`.
4. Global Lab Tracker returned it as `fitted`.
5. Attempting to move backwards to `received` returned 409.
6. A lab-service purchase and lab-scoped supplier payment were created.
7. Supplier statement loaded successfully.
8. Finance Transaction Record contained the supplier payment.
9. The payment and purchase were voided for cleanup.

**Result:** PASS.

### 9.5 Follow-up state synchronization

1. A follow-up was created.
2. `called` and `no_answer` events were added.
3. It was rescheduled.
4. It was marked caught.
5. Patient follow-up history returned `caught`.
6. A second follow-up was created and cancelled.
7. Patient history returned `cancelled`.

**Result:** PASS for action routes; base edit remains undeployed.

### 9.6 Clinical records to Patient Record

- Note creation appeared in notes.
- Prescription creation appeared in prescriptions.
- Odontogram save appeared in odontogram GET.
- Periodontal save appeared in chart GET.
- Canal measurement appeared in session GET.
- Clinical events were followed by a successful timeline read.

**Result:** PASS.

### 9.7 Staff and protocol relationships

- The synthetic doctor was used in Work Entry, canal measurements, treatment
  completion, prescription and salary payout.
- The doctor was safely made inactive after dependent tests completed.
- The source protocol was deactivated after clinical work.
- The copied patient treatment plan retained the same patient-protocol ID.

**Result:** PASS.

---

## 10. Security and isolation results

| Security case | Result | Evidence/limitation |
| --- | --- | --- |
| Missing clinic authentication | PASS | Every clinic route returns the clinic auth boundary locally; staging core and exhaustive sweep confirm it except the two missing deployed routes. |
| Invalid token | PASS | Deployed `/v1/me` returned 401 `clinic_auth_required`. |
| Clinic token on platform-admin API | PASS | Deployed dashboard returned 403 `platform_access_denied`. |
| Disabled/suspended user | PASS locally | Clinic-auth controller tests cover disabled/suspended mappings. No staging identity was disabled. |
| Missing tenant binding/schema | PASS locally | Auth/controller tests cover unavailable binding/schema behavior. |
| Unknown patient ID | PASS | Staging returned tenant-scoped 404. |
| Known cross-tenant record ID | NOT RUN | Requires a second disposable clinic and a known record from that clinic. |
| Insufficient clinic role | PASS locally | Account-management authorization tests cover admin restrictions. |
| Invalid foreign keys | PASS locally/staging where safe | Validators and workflow failures cover patient/case/staff/supplier relationships. |
| Duplicate/replayed mutation | PASS | Product and payment replay behavior verified in staging. |
| Changed idempotent replay | PASS | Product and payment returned 409 conflicts. |
| Optimistic concurrency | PASS | Product, appointment and calendar stale versions returned 409. |
| Invalid state transition | PASS | Fitted lab order could not move backwards. |
| Malformed payload | PASS | Product, appointment, calendar and patient validation returned expected 422/404 responses. |
| Oversized HTTP body | NOT RUN in staging | Field/file bounds are covered by validators; transport-level body rejection remains a gap. |
| Expired Firebase token | NOT RUN | Invalid-token behavior passed; generating a genuine expired token was not part of the supplied fixture. |

---

## 11. Failures encountered during test development

Not every stopped run represented an application defect. The distinctions are
important.

### 11.1 Initial Firebase credential failure

An early staging attempt reached health and missing-auth checks but Firebase
returned sanitized `INVALID_LOGIN_CREDENTIALS`. No authenticated mutation ran.
Valid runtime credentials were later supplied, and both read and write suites
proceeded.

**Classification:** Environment/test-access issue, resolved.

### 11.2 Prescription returned 409

The first broad write workflow created a case and then attempted a prescription
without selecting the prescribing doctor on that case. The application
correctly rejected it. The script was corrected to assign and re-fetch the case
doctor before prescription and other clinical operations.

**Classification:** Test-data defect; application behavior was correct.

### 11.3 Withdrawn staff document assertion failed

Upload, finalization, download and withdrawal succeeded, but the script expected
the withdrawn item to remain in the public document list. Code inspection
confirmed the list is intentionally active-only. The assertion was corrected
to require absence from the active list.

**Classification:** Test assertion defect; application behavior was correct.

### 11.4 Finance correction reason assertion failed

The correction succeeded, but the script attempted to read the voided source
row from an active-only list. Repository code confirmed the reason is stored on
the source row and in audit metadata, while public lists intentionally return
recorded facts only. The assertion was corrected to verify source removal and
replacement persistence; reason storage remains verified locally at the
repository/service contract.

**Classification:** Test projection misunderstanding; application behavior was
correct.

### 11.5 Deployed route sweep failures

The exhaustive staging route sweep returned two real 404s described in section
7.3.

**Classification:** Product/deployment defect. Fixed locally, not deployed.

---

## 12. Application defects changed locally

### Defect A: patient profile route unreachable

- Controller supported `PUT /v1/patients/:id/profile`.
- Top-level Worker regex omitted `profile`.
- Local fix added `profile` to the patient route group.
- Executable route matrix now protects the path.
- Staging remains 404 until deployment.

### Defect B: base follow-up edit route unreachable

- Controller supported `PATCH /v1/follow-ups/:id`.
- Top-level Worker regex required an action suffix.
- Local fix made the suffix optional while retaining action routes.
- Executable route matrix now protects the path.
- Staging remains 404 until deployment.

### Defect C: patient intake response omitted preferred language

- The schema and `PatientCore` contract contain `preferredLanguage`.
- The intake-created response did not return it.
- Local service response now maps the input field, defaulting to `null`.
- Worker TypeScript and patient-care tests pass with the fix.

No production logic was weakened for testing.

---

## 13. Staging test data and cleanup record

### Final successful workflow

Run ID:

```text
acceptance-20260929T052333Z-28960
```

Append-only retained evidence:

```text
patient:   6b252274-7d2a-40ee-9575-2b9a5b8a2b48
case:      98d78625-eece-4923-8f5f-9f4669a376b9
lab order: 6b40870e-ed50-4c82-a3bd-3ca2dc7f9b6e
```

The associated mutable staff, product, supplier and protocol were deactivated.
Synthetic finance entries were voided after verification. Private media was
withdrawn from the active projection.

### Earlier append-only runs

```text
patient: 4bd6d67c-c21e-41fc-8816-d14c5113970b
case:    1c073540-82b6-4ec4-a3ae-98cea0776ff4
```

```text
patient: d895fc6f-f0f3-46de-88be-f72e87ede207
case:    075f0665-8705-4267-80b4-e5fc0a08701a
```

An interrupted-run cleanup processed 13 suite-owned mutable records:

- 1 active operating expense voided;
- 2 protocols deactivated;
- 3 products deactivated;
- 3 suppliers deactivated;
- 4 staff profiles made inactive.

Clinical facts were not deleted because the data model intentionally treats
them as append-only/auditable records.

---

## 14. Files created or modified by the testing work

### Test and testing-system files

- `apps/platform-worker/test/route-contract/workerAuthMatrix.test.ts`
- `apps/platform-worker/test/route-state/clinicRouteState.test.ts`
- `scripts/test-local.sh`
- `scripts/staging-api-acceptance.sh`
- `workign-approach-informatio/dental-saas-testing-system.md`
- `workign-approach-informatio/dental-saas-testing-execution-report-2026-09-29.md`
- `package.json`

### Application-code fixes

- `apps/platform-worker/src/index.ts`
- `apps/platform-worker/src/clinic/patients/internal/patientCare.service.ts`
- `apps/platform-worker/test/patient-care/patientCare.service.test.ts`

### Explicitly preserved unrelated work

- `flavours/local.env`
- `flavours/staging.env`
- `_archive/`
- `archive/`
- `architecture-docs-archive/`

No unrelated file was reset, deleted, overwritten, committed or pushed.

---

## 15. Interim concerns and required follow-up (superseded)

> This list is retained to show what drove the final campaign. The current
> remaining risks are in section 0.10.

### Priority 1 — review and deploy the two Worker routing fixes

Required before staging endpoint parity can pass:

1. review the local `apps/platform-worker/src/index.ts` route change;
2. run `npm run test:local` again after review;
3. deploy only when separately authorized;
4. rerun `npm run test:staging`;
5. require 133/133 deployed protected routes to reach the auth boundary;
6. run write mode again only after the preflight is green.

### Priority 2 — add real browser automation

The current project has no Playwright/Cypress/component-test setup. A future
browser suite should cover:

- initial loading, empty, success and API-error states;
- snackbars and field-level error feedback;
- search, filter, sort and pagination interactions;
- direct links and browser refresh;
- Back/Forward navigation;
- modal focus and cancellation;
- unsaved-form behavior;
- role-driven visibility;
- responsive/mobile behavior only to the extent the current UI supports it.

### Priority 3 — disposable identity and tenant fixtures

Provide isolated fixtures for:

- user creation, disable/enable, role and password changes;
- clinic profile mutation and restoration;
- a second clinic with a known record for live cross-tenant denial;
- a platform-admin identity for successful control-plane operations;
- a disabled clinic user and expired Firebase token.

### Priority 4 — transport and load boundaries

Add explicit Worker-level coverage for:

- maximum request body size;
- malformed/non-JSON uploads;
- timeout/retry behavior;
- pagination volume;
- parallel replay races;
- R2 unavailable/object-missing cases in an isolated environment.

---

## 16. Interim doctrine before final deployment (superseded)

The testing campaign supports the following claims:

1. The local application and Worker compile, lint, test and build successfully.
2. Every active Worker endpoint shape is represented by executable local
   route/auth coverage.
3. The real staging clinic can authenticate and execute the primary clinical,
   finance, lab and record-management workflows.
4. Tested writes persist and are visible through independent read requests and
   downstream projections.
5. Important idempotency, stale-version, invalid-state and validation failures
   behave as expected.
6. Private staff and patient objects round-trip through staging R2 with matching
   checksums.
7. Finance corrections require reasons and preserve immutable/auditable source
   facts according to the repository contract.
8. The two missing deployed routes prevent a claim of complete staging parity.
9. Browser rendering and multi-tenant live penetration coverage remain explicit
   gaps and are not represented as completed work.
10. No production system, external configuration or unrelated user work was
    changed.

The appropriate current decision is: **accept the local testing system and the
successful staging workflow evidence, but do not declare staging fully aligned
until the two Worker route fixes are reviewed, authorized for deployment, and
the 133/133 route sweep passes.**

---

## 17. Git state at the interim report checkpoint (historical)

Branch:

```text
cloudfare-staging
```

No commit or push was performed. Task-owned changes remain available for review
alongside preserved unrelated local flavour and archive changes.
