# Sajilo Dental Dental SaaS Working Approach

## Purpose and boundary

This project builds the new Cloudflare-based clinic SaaS from scratch. The
canonical design is in `../../system/detailed-architecture/`.

The existing `cloudfare-staging` branch and the archived staging implementation
in `../archive/staging-reference-2026-09-25/` are reference material only. Use
them like a Figma design and a clinic-workflow example: they may inform screen
layout, labels, interaction patterns, and practical flow. Do not copy their
code or treat their Firebase configuration, Firestore data model, Worker code,
or business logic as the implementation base for this platform. Every new
Dental SaaS UI and backend implementation is written for the Cloudflare/Firebase
architecture defined in this repository's canonical architecture documents.

This work must not modify the `tiwariabishek44/dental-management-system`
production repository, Firebase project `dental-management-system-2092e`, real
clinic data, or live deployment.

## Local UI and staging release discipline

First complete UI-local and backend-local verification together. Then push and
deploy the bounded backend change to `cloudfare-staging`; this releases the
Platform Worker and its generated Clinic D1 bindings only. It must not
automatically publish the frontend to Firebase Hosting.

When a backend milestone adds a Clinic D1 migration, the controlled Clinic D1
upgrade is part of that backend release. Existing tenants must be marked
`applying`, upgraded and verified before the Worker relies on the new schema;
new tenants receive the complete ordered migration set during provisioning.
This is a controlled platform operation, never a browser-side migration and
never an unreviewed deploy shortcut.

Next, run the local UI in the `staging` flavour (`npm run dev:staging`) against
the deployed Cloudflare staging backend and complete the integration check.
Keep ordinary UI changes local while refining them. At an intentional end-of-day
UI release, trigger the dedicated frontend GitHub Actions workflow manually
after the completed local staging-flavour check. It builds the staging flavour
and publishes its `out/` artifact to Firebase Hosting. A normal
`cloudfare-staging` backend push must never publish the clinic UI.

### Cloudflare staging deployment credentials

Cloudflare staging is already provisioned: Super Admin tenant creation, Clinic
D1 bindings, Finance, and patient care all use that same deployed Platform
Worker. A local terminal does **not** automatically receive GitHub Environment
secrets, even when the repository and tenant are correctly configured.

```text
local UI (`npm run dev:staging`) → deployed staging Worker
committed `apps/platform-worker` change → push to `cloudfare-staging`
GitHub Actions `cloudfare-staging` environment → Worker deploy
```

- The deployment workflow is `.github/workflows/cloudfare-staging-deploy.yml`.
  It runs for pushed `apps/platform-worker/**` changes on `cloudfare-staging` and uses
  the GitHub Environment secret `CLOUDFLARE_API_TOKEN`.
- Never put that token in frontend code, `apps/clinic-web/environments/*.env`, committed `.env`
  files, docs, screenshots, or chat. It is a deploy credential, not an app
  runtime setting.
- A direct local `wrangler deploy` is optional. It requires a separately
  injected `CLOUDFLARE_API_TOKEN`; a missing local shell variable does not mean
  the tenant, Control D1, Clinic D1, Firebase sign-in, or GitHub staging setup
  is broken.
- When a newly built local UI shows `Route not found`, first compare its Worker
  path with the deployed Worker version. For a new authenticated route, commit
  and push the verified `apps/platform-worker` change, wait for the staging deployment
  workflow to pass, then reload the local staging-flavour UI.

## Prerequisite: provisioned tenant

Dental SaaS feature work begins against a real tenant created by Super Admin
M1. That tenant has:

```text
Control D1 tenant record and active clinic-user mapping
isolated Clinic D1 database
complete released Clinic D1 migration set
private R2 tenant prefix
first clinic Admin identity
```

The complete Clinic D1 migration set includes every currently locked table from
the foundation, appointment, patient-care, and archived finance-design documents;
it is not foundation tables only. The provisioner and Dental SaaS Worker must
use one versioned migration bundle, never separate copies of the schema.

## Clinic-user access rule

The temporary same-menu rule used during the first build stage has ended.
Current Admin, Doctor, and Reception workspace access and enforcement are
defined only by
`../../system/detailed-architecture/11-clinic-role-access-management.md`.
Implementation must keep the frontend presentation and Worker capability checks
aligned with that canonical policy.

This does not weaken platform security:

```text
clinic user → own tenant only
disabled user → no access
clinic user → never Super Admin access
browser → never direct D1 or R2 access
```

## Implementation organisation

New Dental SaaS code uses a feature-oriented layout. This keeps the browser
application and the trusted Worker easy to navigate without treating the old
Firebase-era implementation as a code base.

```text
apps/clinic-web/src/app/
  login/                    clinic-user sign-in routes
  clinic/                   authenticated clinic workspace routes
  components/
    auth/                   sign-in/session presentation
    shell/                  shared clinic workspace chrome
    shared/                 reusable UI primitives and feedback
  features/<feature>/       one clinic workflow at a time
  lib/                      Firebase client, API client, runtime config, UI types

apps/platform-worker/src/
  index.ts                  small Worker entry point and route dispatcher
  shared/                   common HTTP, validation, Firebase, and audit helpers
  features/<feature>/       clinic feature controller, service, repository, DTOs, and types
  platform/                 Super Admin/control-plane modules as they are incrementally extracted
apps/platform-worker/test/<feature>/ Worker feature and tenant-isolation tests
```

For the Worker, the familiar service layers remain explicit even though
Cloudflare Workers use functions rather than Spring annotations:

```text
route handler (controller) → service → D1 repository → response DTO
```

`index.ts` must not become the home for new clinic business logic. Existing
platform-control code remains stable and is extracted incrementally when a
related change requires it; a folder-structure cleanup must never delay or
risk a bounded clinic milestone.

The working structure is established with D1. Each later feature owns its
frontend feature folder and matching Worker feature folder, while shared
tenant-resolution and security code remains centralised in `apps/platform-worker/src/shared/`.

## Milestone order

### D1 — Shared clinic foundation

After Super Admin M1, connect the Dental SaaS frontend and Worker to the new
tenant identity/routing contract. Prove authenticated `/me`, tenant isolation,
and a usable empty clinic shell.

#### D1 local implementation

- The Dental SaaS browser provides Firebase email/password clinic sign-in and
  an authenticated empty clinic workspace. The old staging application informed
  layout and workflow only; no legacy UI or backend code is reused.
- `GET /v1/me` is the first clinic Worker route. It verifies the Firebase token
  and current Firebase account state, resolves the single enabled `clinic_user`
  from Control D1, and ignores any browser-supplied tenant selector.
- The Worker permits Clinic D1 access only when the resolved tenant is active,
  its server-side D1 binding is active and allowlisted, and its expected Clinic
  D1 schema version is verified. The binding name, database ID, R2 prefix, and
  tenant-routing decisions never enter the browser response.
- The response returns only the clinic user, clinic presentation profile, and
  active branches needed to render the empty shell. All three current
  `clinic_user` roles receive this same clinic experience; role-specific UI and
  feature privileges remain a later decision.

#### D1 local verification and staging gate

- Focused Worker tests cover missing authentication, browser tenant-selector
  rejection, suspended-tenant denial, and an absent generated Worker binding.
- Local Worker verification confirms `/v1/me` returns `401
  clinic_auth_required` without a Firebase token; the Worker health route
  remains available.
- Frontend typecheck, lint, and local production build must pass before this
  milestone is staged.
- Before D1 is accepted, deploy the completed bounded milestone once to
  `cloudfare-staging`, then sign in using the provisioned clinic-admin account
  and record successful `/v1/me`, empty-shell access, and tenant-isolation
  evidence. No deployment occurs during ordinary local iteration.

### D2 — Staff

Build clinic profile/branches as needed for the staff workflow, then
`staff_profiles` and staff documents. Staff profiles are clinic personnel, not
login accounts. This milestone provides the doctor/staff references used by
later work.

### D3 — Treatment protocols

Build `treatment_protocols` and `protocol_stages`: clinic-configured protocol
name, clinical flags, ordered stage names, and whole-NPR default prices. This
is reusable clinic configuration, not patient treatment work yet.

The D3 starting experience is not an empty form. The restricted provisioner
copies the versioned `dentmitra-clinical-starter-v2` pack into each new
Clinic D1 with all stage prices set to `0` NPR. The clinic sees a table of its
own saved templates, opens **Detail**, and may edit names/stages/prices,
reorder, retire a stage, or add a custom protocol. The existing staging/archive
flow is a UI and workflow reference only; the pack data, Worker API, migration,
and Clinic-D1 records are new-platform implementation.

For an existing clinic, first run the controlled Clinic-D1 schema upgrade, then
the restricted add-missing starter-pack seed. It never overwrites clinic
protocols or prices, and the Super Admin sees only pack/version operation
evidence—not the clinic's clinical configuration.

The `upgrade-and-seed-clinic-starter-protocols` staging workflow performs those
two steps in that order for one named active tenant. It is deliberately manual,
requires the staging confirmation phrase, and is never run against verification
or failed tenants as a batch shortcut.

### D4 — Finance UI migration and Product List backend slice

The prior Firebase staging Finance UI has been copied into the active frontend:
Transaction Record, Patient Payments, General Expenses, Salary Payments,
Product List, Purchases, Supplier List, and Supplier Payments. The existing
layout and interaction model are retained as a UI reference; only the data
adapter changes feature by feature.

The Product List is the first real Finance backend slice. It reads and writes
the canonical tenant-local `products` table through authenticated Worker routes
at `/v1/clinic/products`. Product create/update commands are idempotent,
optimistically versioned, and write tenant-local audit evidence in the same D1
operation. The browser maps the legacy presentation labels to the canonical
D1 enum values; it does not select a tenant or write D1 directly. Product List
records therefore persist across a refresh.

The later Finance slices replaced the remaining session-only adapters with
Worker-backed providers. Their completion state is maintained in
`finance-backend-ui-integration-plan.md`; the demo provider is compatibility
plumbing only and no longer owns active Finance records.

### D5 onward — remaining clinic modules

Build appointments, patients, chief complaints, patient-specific treatment
protocols/stages, completed-stage charges, payments, notes, lab, prescriptions,
private media, charts, follow-ups, reporting, and recovery one complete
workflow at a time.

#### D5 local implementation checkpoint (2026-09-28)

Appointments and Calendar tasks are persisted and wired. The Patient Care
workspace now includes registration/cases, Work Entry finalisation, charts,
canal records, prescriptions, lab orders, private R2 media, Follow-ups,
Patient Detail/timeline, Billing Ledger actions, Patient Payments, and
Treatment Progress projections. Finance operational modules are Worker/D1
backed, including atomic correction flows and the calculated Transaction
Record. Clinic Profile and tenant-scoped User Management have active Worker
surfaces. The next gate is the combined staging build, deployment, schema
alignment, and authenticated acceptance run; local completion alone is not a
release claim.

## Parallel-work rules

After D1 is merged:

```text
Staff                 → may run in its own short-lived worktree
Treatment protocols   → may run in parallel in its own short-lived worktree
```

Each worktree has one named milestone, one owning Codex session, and clear file
ownership. Every milestone must be rebased/integrated against the current
new-platform integration branch, tested, merged, and then have its worktree
removed. Do not recreate the old long-lived numbered-worktree pattern.

## Integration rules

1. Never merge new work into the old staging/Firebase experiment branch.
2. Use a fresh Dental SaaS new-platform integration branch.
3. The Worker remains the only path from frontend to Control D1, Clinic D1,
   and R2.
4. Whole NPR values are stored as integer amounts; no floating-point money.
5. Clinical and financial writes are idempotent and preserve auditable history.
6. A feature is merged only after tenant-isolation and milestone workflow tests
   pass.
