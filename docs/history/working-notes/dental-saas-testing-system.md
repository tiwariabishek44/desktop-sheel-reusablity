# Dental SaaS testing system

**Status:** active source of truth for testing the current `cloudfare-staging`
implementation. Last reconciled from live frontend, Worker routes, D1
migrations, flavour files, and tests on 2026-09-29. This document deliberately
does not treat archive directories as implementation.

## 1. Scope and evidence

The current application is a Next.js clinic workspace backed by the deployed
Cloudflare Worker and Firebase staging Authentication. The browser obtains a
Firebase ID token; the Worker resolves the clinic user, tenant, D1 binding and
schema server-side. The browser never selects a tenant or accesses D1/R2
directly.

Source evidence:

- Browser tabs, direct-link parameters, and canonicalisation:
  `app/lib/clinicRouteState.ts`.
- Enabled workspace selection: `app/components/shell/ClinicWorkspace.tsx` and
  `app/features/legacy-clinic/LegacyStagingUi.tsx`.
- Live Worker dispatch: `apps/platform-worker/src/index.ts`; feature controllers are
  under `apps/platform-worker/src/clinic/`.
- Persistent entities: `apps/platform-worker/migrations/clinic/0001_clinic_schema.sql`
  through `0013_patient_profile_language.sql`.
- Staging target: `flavours/staging.env` (`NEXT_PUBLIC_API_BASE_URL`) and
  `apps/platform-worker/wrangler.jsonc`. The acceptance runner refuses an URL that is
  not the expected `cloudfare-staging` Worker.

### Deliberately out of current clinic scope

| Item | Evidence | Treatment |
| --- | --- | --- |
| `/v1/platform/*` Super Admin/control-plane API | Registered in `apps/platform-worker/src/index.ts`; no matching clinic tab exists in `clinicRouteState.ts`. | Full route/auth inventory is tested locally. Privileged success acceptance needs a separate disposable platform-admin account and is not mixed with clinic data. |
| Archive and `_archive` applications | Untracked/archive directories; working approach calls the prior staging implementation reference material only. | Not tested or changed. |
| Mobile-specific UX | No mobile viewport or responsive acceptance framework/configuration is present. | Visual mobile acceptance is a tracked gap, not an invented automated suite. |
| Removed/hidden navigation | New Patient is intentionally hidden from top navigation but still enabled through its route and Work Entry handoff. | Covered as a direct-URL and workflow page, not excluded. |

## 2. Page and workflow traceability matrix

`P` means persistence/read-after-write is exercised by the write-mode staging
runner; `R` means a safe staging read is exercised in read-only mode; `L` means
local Worker/controller/validator coverage. Browser URL-state is covered by
`apps/platform-worker/test/route-state/clinicRouteState.test.ts`.

| Page/module | User operations currently implemented | Frontend/Worker API family | Durable entities | Downstream effects | Automated coverage |
| --- | --- | --- | --- | --- | --- |
| Sign-in and clinic bootstrap | Firebase email/password, persisted session hydrate, `/me`, sign-out/error/retry | Firebase Auth; `GET /v1/me` | Control D1 `clinic_users`, tenants/binding/schema state | Resolves clinic identity and default branch | L auth controller + all-route auth matrix; staging health/401/session |
| Follow-ups | list/filter, create, called/no-answer contact events, reschedule/update, caught/cancelled, patient history | `/v1/follow-ups*`, `/v1/patients/:id/follow-ups` | `follow_ups`, `follow_up_contact_events` | Patient timeline/worklist; calendar-style follow-up read model | L patient controller/service; R list; P create, both contact outcomes, reschedule, caught, cancel, history and timeline |
| Appointments | day/doctor list, create, reschedule, status: arrived/cancelled/no-show | `/v1/appointments*` | `appointments` | Calendar/day-book projection only; no patient/finance side effect by contract | L service; R list; P create/cancel/read-after-write |
| Calendar | date-range list, task create, complete, archive | `/v1/calendar-tasks*` | `calendar_tasks` | Operational calendar only | L service; R range; P create/complete/archive |
| New Patient | register/search, core/medical/allergy record, optional planned complaint | `/v1/patient-intakes`, `/v1/patients*` | `patients`, `patient_medical_profiles`, `patient_allergies`, `chief_complaints`, copied plan tables | Opens Work Entry/Patient Record; patient number allocation | L service/controller; R search; P synthetic patient + fresh core/plan fetch |
| Work Entry | case read/update, add/cancel plan/stage, reopen/complete case, complete stages, extra work, clinician attribution | `/v1/work-entry/cases`, `/v1/chief-complaints/:id/*`, `/v1/clinical-work/finalise` | complaints, case doctors, copied protocols/stages, completed-doctor rows | Charge/ledger, Treatment Progress, patient timeline, possible follow-up | L controller/service; P finalisation then ledger and Treatment Progress reads |
| Canal measurements | list/create patient-plan-scoped session | `/v1/patients/:id/canal-measurements` | `canal_measurement_sessions`, `canal_measurement_records` | Patient clinical view/timeline context | L controller/service/auth dispatch; P eligible open case + selected doctor create and fresh list read |
| Patient Record: directory/profile | search/filter, core profile edit, direct detail state | `GET /v1/patients`, `GET core`, `PUT profile` | patients, medical profile, allergies | Work Entry and all patient views share core | L parser/controller + route matrix; P successful profile update and fresh core fetch. Browser directory/profile and reload passed; directory search is not yet URL-backed. |
| Patient Record: notes/timeline | create/withdraw notes, chronological timeline | `/v1/patient-notes*`, `/v1/patients/:id/notes|timeline` | `patient_notes` plus timeline source tables | Work Entry and Patient Record read same clinical history | L controller/service; P create/read/timeline |
| Patient Record: odontogram/periodontal | read/save clinical marks and chart | `GET/PUT odontogram`, `GET/PUT periodontal-chart` | `odontogram_entries`, `periodontal_chart_entries` | Patient clinical record | L parser/auth-dispatch; P odontogram and periodontal save/fresh read |
| Patient Record: treatment plan | read copied plans, cancellation controls | `/v1/patients/:id/treatment-plans`, case plan/stage cancel | `chief_complaint_treatment_protocols`, stages | Work Entry and Treatment Progress | L service/controller; P planned case fresh read |
| Patient Record: lab/X-ray | list/create/update lab, list/upload/finalise/view/replace/withdraw private imaging | `/v1/lab-orders*`, patient lab list, `/v1/patient-media*` | `lab_orders`, `patient_media_assets`, tenant R2 objects | Lab Tracker, patient timeline and Lab view | L lab/service + all-route auth; P lab sent→received→fitted and both patient/global reads; P R2 intent→byte upload→finalise→download checksum→withdraw→active-list removal |
| Patient Record: prescriptions | create/withdraw/correct/list | `/v1/prescriptions*`, patient prescriptions | `prescriptions`, `prescription_items` | Timeline and clinical view | L patient controller/service; P create/list |
| Patient Record: billing/payments | ledger list, payment, immutable correction/reversal | patient payments/ledger routes | `patient_ledger_entries`, `patient_account_balances` | Transaction Record cash-in / patient balance | L patient service/controller; P completion charge, idempotent payment replay/conflict, payment→transaction record, reversal, charge correction with stored reasons, final zero balance |
| Treatment Progress | case/patient derived projection | `GET /v1/treatment-progress` | read model from patients, stages, ledger, follow-ups | Shows Work Entry completion state | L service; R/P projection fetch |
| Lab Tracker and Lab suppliers | list/filter/status update, scoped suppliers, supplier statement | `/v1/lab-orders*`, suppliers and statement | lab orders; suppliers/purchases/payments | Patient lab view and supplier balance | L lab/supplier tests; R lists; P sent→received→fitted, backwards-transition rejection, patient/global synchronization, lab-service purchase/payment, statement and finance transaction |
| Finance: product list | list/create/update/retire | `/v1/clinic/products*` | `products` | Purchase product selection | L service/controller; R list; P create then purchase |
| Finance: supplier list/detail | list/create/update/deactivate, calculated statement | `/v1/clinic/suppliers*` | `suppliers`, purchase/payment projections | Purchases, Lab supplier records, balances | L service/controller; R list; P create + purchase/payment |
| Finance: purchases | list/create/void/correct | `/v1/clinic/purchases*` | `purchases`, `purchase_lines` | Supplier due and Transaction Record cash-out context | L service/controller; R list; P create→reasoned correction→replacement projection→void |
| Finance: supplier payments | list/create/void/correct | `/v1/clinic/supplier-payments*` | `supplier_payments` | Supplier statement and Transaction Record | L service; R list; P create→reasoned correction→replacement projection→void plus lab-scoped payment |
| Finance: general expenses | list/create/void/correct | `/v1/clinic/operating-expenses*` | `operating_expenses` | Transaction Record | L service/controller; R list; P create→reasoned correction→replacement projection→void |
| Finance: salary payments | list/create/void/correct | `/v1/clinic/salary-payouts*` | `salary_payouts` | Transaction Record | L service; R list; P create→reasoned correction→replacement projection→void |
| Finance: transaction record | filtered cash rows plus Worker-calculated overview | `GET /v1/clinic/transaction-record` | finance/patient facts and current balance projections | Finance summary | L parser/service; R list; P purchase/payment/expense/salary facts then fresh record read |
| Staff | directory/detail, create/update/inactivate, document R2 lifecycle | `/v1/clinic/staff*` | `staff_profiles`, `staff_documents`, R2 | Doctor selectors, case doctors, prescribing/canal/salary references | L staff/document validators + route matrix; R list; P document upload/download checksum/withdraw, doctor used throughout clinical workflow, then inactivated and re-read |
| Treatment Protocols | list/detail/create/update/retire/stage reorder | `/v1/treatment-protocols*` | `treatment_protocols`, `protocol_stages` | New patient/copied plans; existing plans keep snapshots | L service/controller/starter pack; R list; P template→copied plan→clinical work→template deactivation while copied patient plan remains unchanged |
| Clinic Profile | load/update/reset unsaved draft | `/v1/clinic/profile` | singleton `clinic_profile` | Workspace identity/defaults | L account service/auth matrix; P safe no-op update, idempotent replay and fresh read; browser identity render passed. |
| User Management | list/create user, enable/disable/role/password change | `/v1/clinic/users*` | Control D1 `clinic_users`, Firebase identity | Login and role access | L account service/auth matrix; P disposable user create/password/auth/role/stale-conflict/disable and disabled-token denial; browser dialogs/read passed. |

## 3. API inventory and contract matrix

All API families below require `Authorization: Bearer <Firebase ID token>` unless
noted. Mutating clinic routes require `Idempotency-Key` (bounded to 128
characters); JSON mutations use `Content-Type: application/json`. Clinic actor
resolution validates Firebase account state, enabled user mapping, active tenant,
generated D1 binding, and expected clinic schema before entity access.

| Method/path family | Success / response envelope | Validation, auth, conflict/not-found | Tables/entities and effects |
| --- | --- | --- | --- |
| `GET /health` | 200 `{service,environment,status}` | public | no write |
| `GET /v1/me` | 200 `{session:{clinicUser,clinic,branches}}` | 401 `clinic_auth_required`; 403 disabled/suspended; 503 binding/schema unavailable | Control D1 identity/binding only |
| `GET,POST /v1/clinic/staff`; `GET,PATCH /v1/clinic/staff/:id` | list `{staff}`, create 201 `{staff}`, item `{staff}` | 422 bounded name/date/email/whole-NPR; 409 idempotency/version; 404 item | `staff_profiles`, command receipt/audit |
| `GET,POST /v1/clinic/staff/:id/documents`; `PUT content`; `POST finalise|download|withdraw` | list/intents/item 200/201; content/withdraw 204 | 422 MIME/size/checksum/reason; 404 staff/doc; auth/tenant denial | `staff_documents`, tenant R2 |
| `GET,POST /v1/clinic/products`; `PATCH /:id` | `{products}` / `{product}` | 422 enum/whole data, 409 version/replay | `products`; purchase selector |
| `GET,POST /v1/clinic/suppliers`; `PATCH /:id`; `GET /:id/statement` | `{suppliers}`, `{supplier}`, `{statement}` | 422 enum/date/money, 409 version/replay, 404 | `suppliers`; calculated purchase/payment/lab projection |
| `GET,POST /v1/clinic/operating-expenses`; `POST /:id/void|correct` | list `{operatingExpenses}` and `{operatingExpense}` | 422 reason and canonical cash values; 409 replay; 404 | append-safe expense and audit; transaction record |
| `GET,POST /v1/clinic/purchases`; `POST /:id/void|correct` | `{purchases}` / `{purchase}` | 422 supplier/product/lines/totals/reason; 409 replay; 404 | `purchases`, `purchase_lines`; supplier balance |
| `GET,POST /v1/clinic/supplier-payments`; `POST /:id/void|correct` | `{supplierPayments}` / `{supplierPayment}` | 422 supplier/scope/payment/reason; 409 replay; 404 | `supplier_payments`; statement and transaction record |
| `GET,POST /v1/clinic/salary-payouts`; `POST /:id/void|correct` | `{salaryPayouts}` / `{salaryPayout}` | 422 active staff/period/money/reason; 409 replay; 404 | `salary_payouts`; transaction record |
| `GET /v1/clinic/transaction-record?from&to` | 200 calculated `{transactions,cashInTotal,cashOutTotal,netCashAmount,overview}` | 422 invalid/inverted range | derived finance/patient-payment rows and balance projections |
| Protected request timing/auth reuse | `Server-Timing` aggregates; signature each request, positive-only short reuse | no token/identity/SQL values exposed; denied/failed lookup never reused | cache coalescing, expiry, denied/failed lookup and auth-boundary tests |
| `GET,POST /v1/treatment-protocols`; `GET,PUT /:id` | `{treatmentProtocols}` / `{treatmentProtocol}` | 422 stage order/price/active config; 409 row version; 404 | protocol and stage templates, never overwrites patient snapshots |
| `GET,POST /v1/appointments`; `PATCH /:id`; `POST /:id/status` | `{appointments}` / `{appointment}` | 422 date/time/body; 409 overlap/stale state; 404 | `appointments`, audit/receipt |
| `GET,POST /v1/calendar-tasks`; `PATCH /:id`; `POST /:id/archive` | `{calendarTasks}` / `{calendarTask}` | 422 range/state/version; 409 stale state; 404 | `calendar_tasks`, audit/receipt |
| `GET,POST /v1/lab-orders`; `PATCH /:id`; `GET /v1/patients/:id/lab-orders` | `{labOrders}` / `{labOrder}` | 422 patient/case/lab supplier/status; 409 invalid regression/replay; 404 | `lab_orders`, patient/lab views |
| `GET /v1/clinic/profile`; `PATCH` | `{profile}` | 403 `clinic_admin_required`, 422 profile/version | `clinic_profile` |
| `GET,POST /v1/clinic/users`; `PATCH /:id`; `POST /:id/password` | `{users}` / `{user}` | 403 admin only, 422 account/password/version; Firebase failure maps safely | Control D1 clinic users + Firebase Auth |
| `GET /v1/patients?q&cursor`; `POST /v1/patient-intakes` | `{patients,nextCursor}` / 201 `{patient}` | 422 intake/medical/allergy/plan; 409 replay; tenant-scoped not-found | patient core/profile/allergies/case/plan snapshots |
| `GET core`; `PUT profile`; `POST complaints|cases`; `GET ledger|follow-ups|treatment-plans|prescriptions|notes|timeline` | 200 named envelope | 422 versions/foreign keys; 404 scoped patient; 409 stale values | patient record aggregate/read models |
| `GET/PUT odontogram`; `GET/PUT periodontal-chart`; `GET/POST canal-measurements` | `{marks}`, `{chart}`, `{sessions}` | 422 FDI/chart/case/eligible protocol; 409 where applicable | clinical chart and canal tables |
| `GET /v1/work-entry/cases`; `GET,PUT /v1/chief-complaints/:id/work-entry`; plan/stage add/cancel, case reopen/complete | case/read envelopes | 422 foreign key/version/reason; 409 invalid state | cases, copied plans/stages/case doctors |
| `POST /v1/clinical-work/finalise`; `GET /v1/treatment-progress` | 201 `{finalisation}` / `{patients}` | 422 planned stage/doctor/amount; 409 already completed/replay | stage completion, audit, ledger/balance and progress projection |
| `POST /v1/patients/:id/payments`; `GET /v1/patient-payments`; ledger `POST correct|reverse` | 201 `{payment}`; ledger `{correction|reversal}` | 422 cash/discount/reason/version; 409 immutable/stale | ledger entries, account balances, transaction projection |
| `POST /v1/prescriptions`; `POST /:id/withdraw|correct`; `POST /v1/patient-notes`; `POST /:id/withdraw` | named 201/200 envelopes | 422 active doctor/case/items/reason; 409 stale/immutable; 404 | prescriptions/items and notes; timeline |
| `GET,POST /v1/follow-ups`; patient list; contact event; `PATCH /:id|schedule`; `POST caught|cancel` | `{followUps}`/`{followUp|event}` | 422 date/time/reason/version; 409 invalid state; 404 | follow-ups/contact events, timeline/worklist |
| patient-media intent/list/content/finalise/view/replace/withdraw family | 201 intent, 204 content/withdraw, 200 list/view | 422 x-ray metadata/MIME/checksum/reason; 404 scoped asset | `patient_media_assets`, private tenant R2, timeline |
| `GET,POST /v1/platform/tenants`; `GET /tenants/:id`; `POST /tenants/:id/provision|logo`; `GET /tenants/:id/commercial-summary` | control-plane tenant envelopes | Firebase platform-admin required; route-specific 422/404/409 | Control D1 tenant/binding/provisioning; no clinic UI |
| `GET,POST /v1/platform/trials`; `GET /trials/:id`; `POST /trials/:id/extend|convert|cancel` | trial envelopes/actions | Firebase platform-admin required; route-specific 422/404/409 | Control D1 trial lifecycle; no clinic UI |
| `GET,POST /v1/platform/leads`; `PATCH /leads/:id`; `GET,POST /v1/platform/billing`; `GET,PATCH /billing/:id`; `GET,POST /v1/platform/domains`; `GET,PATCH /domains/:id`; `GET /v1/platform/dashboard` | control-plane envelopes | Firebase platform-admin required; route-specific validation/not-found/conflict | Control D1 commercial/domain/dashboard records; no clinic UI |

The executable route inventory at
`apps/platform-worker/test/route-contract/workerAuthMatrix.test.ts` contains every
registered method/path shape, including all platform paths, and verifies it
reaches protected dispatch rather than a false 404/405.

## 4. Cross-module dependency matrix

| Origin | Required downstream verification | Test implementation |
| --- | --- | --- |
| Treatment stage completion | immutable patient charge and balance, Treatment Progress, patient timeline | service/controller tests; staging finalises a copied stage and reads ledger, progress and timeline through fresh requests |
| Patient payment | ledger totals/balance and Transaction Record cash-in | staging creates, safely replays, rejects changed replay, reads zero balance and matches the payment ID in Finance Transaction Record |
| Ledger correction/reversal | audited reason, immutable link and calculated totals | patient service/controller tests plus staging payment reversal and charge correction; each reason is returned in the immutable linked entry and totals are re-read after every mutation |
| Lab order | Lab Tracker and patient lab view | staging creates `sent`, reads patient view, transitions through received/fitted, reads global tracker, and rejects a backwards transition |
| Supplier purchase/payment | supplier statement/due and Finance Transaction Record | staging creates a purchase and payment, then verifies separately that purchase volume and supplier due change while only the payment changes cash-out; reads fresh Worker projections, then voids both |
| Follow-up state | patient follow-up history and worklist/contact state | staging creates, records called/no-answer, reschedules, catches, separately cancels, and reads patient history |
| Appointment state | Appointments/day-book; no patient/finance side effect | appointment tests and staging create/reschedule/stale-conflict/cancel/fresh day read |
| Work Entry changes | patient treatment plans/timeline/ledger/progress | patient service/controller and staging finalisation readbacks |
| Prescription, clinical note, periodontal, canal, odontogram and X-ray | matching Patient Record tab and timeline/read model | staging creates each record, re-reads its patient endpoint, verifies media bytes by SHA-256, and reads the combined timeline |
| Staff clinician | salary, prescription/case clinician selector | synthetic doctor is assigned to the case, then used for canal measurements, stage completion, prescription and salary before safe inactivation |
| Protocol change | new copied patient plan, stored plan snapshot unaffected | staging creates a template and copied patient plan, completes work, deactivates the template, then verifies the historical patient protocol ID is unchanged |
| Clinic profile/user changes | workspace identity and subsequent login/role access | staging performs a safe profile update/replay/fresh read and a disposable-user create/password/sign-in/role/stale-conflict/disable/denial flow |

## 5. Security, isolation, and error coverage

- Missing authentication: every registered API method/path is exercised in the
  Worker auth matrix; clinic paths must return `clinic_auth_required`, platform
  paths `platform_auth_required`.
- Invalid token is also verified against the deployed Worker. A disposable
  staging login is disabled and its existing token is then denied. Controller
  tests additionally cover suspended mapping, browser tenant selector
  rejection, no-trial projection, and missing binding/schema state.
- Tenant scope: all clinic repositories operate on `resolveClinicActor`'s
  resolved Clinic D1 binding. Controller tests assert actor-scoped reads; cross
  clinic IDs return scoped not-found. Staging verifies an unknown patient ID is
  404 and that a clinic token is denied from platform-admin routes with 403.
  A true known-record cross-tenant attempt still requires a second disposable
  clinic account and is not simulated with invented identifiers.
- Validation: service tests cover dates, bounded text, enums, positive whole
  NPR, payload shape, foreign keys, clinical state, required finance reasons,
  MIME/size and idempotency input as applicable.
- Conflicts/replay: local services cover all command families. Staging verifies
  identical product/payment replay, changed-payload replay conflicts, stale
  product/appointment/calendar versions and an invalid lab state regression.
- Finance audit: void/correction endpoints require and persist a reason in the
  immutable source row and audit metadata. Repository/service tests cover the
  storage contract; staging verifies the reasoned correction succeeds, the old
  fact leaves the active projection and the replacement persists. The public
  finance lists intentionally return only active facts, so they cannot expose
  the old row's reason. Non-finance editing does not require a reason unless
  its explicit amendment/withdrawal/cancel contract does.

## 6. Test data and authentication strategy

Local tests use mocked D1/R2 seams only where the service boundary is the unit
under test; they do not replace a safe staging integration path. The staging
curl script (`scripts/staging-api-acceptance.sh`) performs actual `curl` calls:

1. derives only API URL and Firebase public Web API key from `flavours/staging.env`;
2. requires `DENTMITRA_STAGING_TEST_EMAIL` and
   `DENTMITRA_STAGING_TEST_PASSWORD` from the invoking environment;
3. never prints tokens, passwords, complete authorization headers, or response
   bodies containing sensitive data;
4. refuses non-`cloudfare-staging` Workers URLs;
5. uses a run-unique `Sajilo Dental acceptance-...` name and idempotency keys;
6. verifies private staff/patient bytes by SHA-256, withdraws those objects from
   active projections, voids synthetic finance facts, archives calendar tasks,
   and deactivates synthetic staff/product/supplier/protocol masters;
7. prints only non-sensitive synthetic clinical IDs that remain append-only and
   cannot safely be deleted.

Do not use production credentials or add credentials to this document,
committed env files, command history, or CI logs.

## 7. Commands

Local complete suite (typecheck, lint, Worker typecheck/tests, local flavour
production build):

```bash
npm run test:local
```

Staging read-only acceptance (safe GET/health/auth verification):

```bash
export DENTMITRA_STAGING_TEST_EMAIL='disposable-staging-account'
export DENTMITRA_STAGING_TEST_PASSWORD='its-password'
npm run test:staging
```

Staging synthetic write and cross-module acceptance:

```bash
DENTMITRA_STAGING_MODE=write npm run test:staging
```

The write mode is deliberate: it creates append-only clinical evidence and
must only target an isolated disposable staging clinic. `readonly` is the
default. Credentials must be injected at runtime; never paste them into the
script, flavour files, documentation or captured logs.

## 8. Execution evidence

| When | Command | Result |
| --- | --- | --- |
| 2026-09-29 | `npm run test:local` | **PASS**: frontend TypeScript, ESLint with zero warnings, Worker TypeScript, 25 Vitest files / 250 tests, and local-flavour Next production build. The route inventory file contributed 134 tests and URL state contributed 3 tests. |
| 2026-09-29 | `npm run build:staging` | **PASS**: staging-flavour Next 15.5.21 production build compiled, type-validated, generated 6 static pages, and exported successfully. |
| 2026-09-29 | `npm run test:staging` with valid runtime-only staging credentials | Core read-only phase **PASS 29/29**: public health, missing/invalid-token denial, Firebase-authenticated session, clinic-token platform denial, validation failures, tenant-scoped 404 and active clinic collection/read-model endpoints. Exhaustive deployed dispatch phase **FAIL 2 / PASS 131 of 133**: staging returns `404 not_found` for `PUT /v1/patients/:id/profile` and `PATCH /v1/follow-ups/:id`; every other registered protected method/path reached the expected auth boundary. Overall command correctly exits non-zero until deployment drift is resolved. |
| 2026-09-29 | Write workflow phase of `DENTMITRA_STAGING_MODE=write npm run test:staging` with valid runtime-only staging credentials | **PASS 134/134** curl requests before the subsequently added exhaustive no-auth route sweep. Covers authentication/authorization, validation, CRUD/state transitions, persistence through fresh requests, R2 byte checks, idempotency, stale conflicts, cross-module projections and cleanup. The route sweep is mode-independent and was separately executed above. Final run ID `acceptance-20260929T052333Z-28960`; retained append-only patient `6b252274-7d2a-40ee-9575-2b9a5b8a2b48`, case `98d78625-eece-4923-8f5f-9f4669a376b9`, lab order `6b40870e-ed50-4c82-a3bd-3ca2dc7f9b6e`. |
| 2026-09-29 | Interrupted-run synthetic cleanup | **PASS**: 13 suite-owned mutable records processed: 1 expense voided, 2 protocols, 3 products, 3 suppliers and 4 staff profiles deactivated. No real clinic or append-only clinical record was changed. |
| 2026-09-29 | Final `npm run test:local` | **PASS**: frontend TypeScript, zero-warning ESLint, Worker TypeScript, 25 Vitest files / 251 tests, 4 URL-state tests, and local-flavour production build. |
| 2026-09-29 | Final `npm run build:staging` | **PASS**: staging production build compiled, typechecked, generated and exported successfully. |
| 2026-09-29 | Final authenticated read-only staging acceptance | **PASS 162 requests** including **133/133** deployed protected routes at the correct auth boundary. |
| 2026-09-29 | Final authenticated write staging acceptance | **PASS 283 requests**. Includes profile persistence, base follow-up edit, disposable user lifecycle/disabled-token denial, CRUD/state transitions, fresh reads, R2, idempotency, conflicts, cross-module projections and supported cleanup. Run `acceptance-20260929T074949Z-10688`. |
| 2026-09-29 | Authenticated browser acceptance and post-deployment regression | **PASS for every enabled clinic module and patient subpage**. Work Entry Recall direct link, hard reload and Back/Forward passed after deployment `45fbab7`; no console errors. Product concerns remain listed below. |

## 9. Known gaps / next required evidence

1. The authenticated browser campaign covered all enabled modules, direct
   links, refresh, Back/Forward, loading completion, representative empty states
   and practical desktop widths, but the repository still has no committed
   browser runner for deterministic failure injection, snackbar assertions and
   modal focus/unsaved-draft automation.
2. Clinic-profile safe update and disposable user-management mutation passed.
   Platform-admin success calls still require a disposable control-plane
   identity and were not attempted with a clinic account.
3. A real known-record cross-tenant attempt requires a second disposable clinic
   and token. Current coverage proves actor-bound databases, scoped unknown-ID
   404 behavior and clinic-token denial from platform APIs, but does not claim a
   two-tenant live penetration test.
4. Oversized request-body rejection at the Worker transport boundary and a
   genuinely expired Firebase token are not forced in staging. Validators cover
   bounded field/file sizes locally; staging covers malformed payloads and an
   invalid bearer token.
5. Three earlier application defects were found during inventory:
   `PUT /v1/patients/:id/profile` and `PATCH /v1/follow-ups/:id` existed in
   their controller but were absent from top-level Worker dispatch; patient
   intake also omitted `preferredLanguage` from its `PatientCore` response
   after that field became required by the current schema/type contract. All
   three were fixed, deployed and protected by tests. Final deployed dispatch
   is 133/133 and successful profile/follow-up writes passed.
6. Append-only synthetic clinical facts remain by design. Final green run:
   patient/case/lab IDs are recorded above. Earlier retained synthetic patients
   include `4bd6d67c-c21e-41fc-8816-d14c5113970b` / case
   `1c073540-82b6-4ec4-a3ae-98cea0776ff4`, and the interrupted diagnostic
   patient `d895fc6f-f0f3-46de-88be-f72e87ede207` / case
   `075f0665-8705-4267-80b4-e5fc0a08701a`. Their mutable master records were
   deactivated and finance facts voided where supported.
7. Current UI concerns: Patient Directory search is not URL-backed;
   Appointment Detail and Purchase Detail do not set their declared URL detail
   IDs; Work Entry periodontal summary can say “Never charted” despite a stored
   chart date; and ledger “Total Collected” is gross rather than net of payment
   reversal adjustments. See the execution report for evidence and severity.
