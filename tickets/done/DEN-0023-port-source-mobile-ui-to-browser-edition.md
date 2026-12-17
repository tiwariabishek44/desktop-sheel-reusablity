# DEN-0023 — Port source mobile UI into Browser Edition

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-11 |
| Updated | 2026-11-11 |

## Problem

The standalone `saas-mobile-ui` prototype contains the approved mobile UI.
Dental SaaS needs the same UI and interactions in its Browser Edition module,
using the existing project structure and no new app framework or backend data.

## Desired outcome

The Browser Edition mobile view reproduces the source prototype UI and
interactions without introducing visual or UX redesign. Only the implementation
structure and shared utilities follow Dental SaaS conventions.

## Scope

- Port the source welcome/login/register views, dashboard, schedule, cases,
  patients, earnings, detail sheet, navigation, copy, styling, sample fixtures,
  and interactions into the existing Browser Edition mobile custom element.
- Preserve the source UI appearance and behavior; do not add screens,
  role-switch controls, copy, or UX patterns absent from the source prototype.
- Keep forms and sample data local to the UI preview. Add no business-data API
  calls or persistent business data.
- Use the Browser Edition's vanilla custom-element/CSS module structure and
  existing shared date utilities; add no framework or dependency.
- Preserve the source Google Fonts typography through the source's existing
  font URLs and the local server's narrowly scoped font CSP allowances.
- Document the source port and UI-only fixture boundary.

## Out of scope

- API, Worker, D1/R2, sign-in behavior, provisioning, or role-policy changes.
- Real patient, clinical, appointment, or financial data integration.
- Next.js app changes, production/staging deployment, or backend mutation.
- Expanding Browser Edition support beyond its current target browsers.

## Acceptance criteria

- [x] The source prototype's screens, visible copy, styling, navigation, sample
  content, and interactions are reproduced in the target custom element.
- [x] The target module adds no mobile backend data requests or persistence.
- [x] Browser Edition documentation describes the source port and local UI-only
  data boundary.

## Impact and dependencies

- Frontend: `apps/mobile-view/`, its asset allowlist, the Browser Edition root
  integration, and the narrowly scoped Google Fonts sources in the local and
  staging Firebase Hosting content security policies.
- Backend/API: None; no mobile data requests or business-data writes.
- Data/migrations: None; local synthetic display fixtures only.
- Authorization/security: Source prototype forms are visual UI only in this
  ticket; no account creation, role grant, or backend integration is added.
  Responsive mobile startup skips the Browser Edition's clinic-auth bootstrap
  so the UI-only prototype does not initialize Firebase or load clinic data.
  The local server and staging Firebase Hosting permit the source's Google
  Fonts stylesheet and font files; no application data is sent to those hosts.
- Operations/deployment: Local code only; no deployment requested.
- Documentation: Mobile-view README and this ticket.
- Dependencies or decisions: User clarified that the UI must be byte-for-byte
  visually identical to `/home/master-x/Desktop/saas-mobile-ui`; do not add
  Admin views or other UI/UX changes. Adapt only the implementation stack to
  Dental SaaS.

## Implementation plan

1. Port the source markup, styles, fixtures, and interactions into the Browser
   Edition mobile module with minimal structural adaptation.
2. Reuse the target project's date utilities and route allowlist for the source
   hero asset.
3. Update the module README and record actual verification evidence.

## Verification

- `node --check` passed for the mobile module, Browser Edition root, and dev
  server. `git diff --check` passed.
- The local staging-flavor browser loaded the source welcome screen at a mobile
  viewport; the source hero image rendered and the page emitted no console
  errors or warnings.
- HTTP checks returned 200 for `/mobile-view/` and the source PNG hero asset;
  the PNG bytes match the original source asset.
- No application test suite was run.

## Delivery record

- Code status: Source-faithful port implemented; verification recorded
- Commits:
- Pull request:
- Staging: Not requested / Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-11-11 — Proposed: recorded the approved mobile UI migration scope.
- 2026-11-11 — Ready: user approved porting the standalone UI into the
  existing Dental SaaS mobile view; backend/data integration is excluded.
- 2026-11-11 — In Progress: began implementing the module migration in the
  dedicated `codex/mobile-view` worktree.
- 2026-11-11 — Verification: screens, auth bridge, synthetic fixtures, route,
  and module documentation implemented; syntax and local HTTP checks passed.
- 2026-11-11 — In Progress: user clarified the mobile product is a role-oriented
  reading UI for Admin and Doctor and requested the complete prototype UI with
  no mobile backend data integration; scope expanded accordingly.
- 2026-11-11 — In Progress: user clarified exact source UI fidelity and asked to
  remove redesigns and additional role UI; implementation returned to the
  source prototype as the sole visual/interaction reference.
- 2026-11-11 — Verification: ported source markup, styles, demo data, and
  interactions into the Browser Edition custom element; restored the original
  hero image; reused shared BS date conversion; prevented mobile clinic-auth
  startup; and updated mobile documentation. Local staging viewport, asset
  response, syntax, and diff checks passed.
- 2026-11-11 — Done: all acceptance criteria met; local staging preview remains
  running at port 3004.
- 2026-11-12 — Workspace location updated to `apps/mobile-view` by DEN-0024;
  original source-port acceptance evidence retained here. The follow-up work is
  limited to the local staging environment.

## Remaining work

Full automated test-suite coverage was not run. Admin-specific screens and
real clinic data remain out of scope because the source prototype does not
contain them; backend integration remains out of scope.
