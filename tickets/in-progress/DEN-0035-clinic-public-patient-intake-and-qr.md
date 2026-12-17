# DEN-0035 — Clinic-scoped public patient intake, review queue, and QR app

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-14 |
| Updated | 2026-11-14 |

## Problem

Reception staff may be busy when a new patient arrives. Clinics need a safe way
for patients to submit basic information before staff create the authoritative
clinical record.

## Desired outcome

Each clinic can share its own intake link and QR code. Patient submissions are
stored only in that clinic's tenant database as pending intake. Authorized
clinic staff can review the submission in Patient Record, complete the existing
patient registration workflow including medical information, and create the
official patient record with a server-assigned patient number.

## Scope

- Add a public intake form with required full name and age, optional phone, sex,
  address, and optional emergency contact name, relation, and phone. Default
  sex to Male and allow changing it in the dropdown.
- Align the public intake form with the mobile-view app's established visual
  language and responsive behavior, informed by its onboarding, login, home,
  and schedule screens.
- Show the linked clinic's stored logo alongside its name on the public intake
  form, with a clear fallback when the clinic has no available logo.
- Present the clinic masthead, the "Patient Registration Form" banner, then the
  intake fields. Use English-only field labels. Place Age and Gender together;
  place Emergency Contact Name and Relation together, with its Phone field
  below them.
- Match the supplied modern registration-form reference: a clinic masthead
  without a slogan, a lavender registration banner with the tooth illustration,
  icon-led fields, a purple submit action, and a privacy footer. Keep text and
  fields live and clinic-specific rather than flattening the page into a
  screenshot. The success confirmation also omits a slogan.
- Give the public form a production-ready visual hierarchy with readable
  typography, accessible touch-sized controls, clear loading/error feedback,
  and a deliberate confirmation state that uses the clinic's existing visual
  language.
- Make the confirmed success state a compact thank-you page with a clear
  success illustration, English-only review guidance, a "What happens next?"
  panel, and a closing thank-you message. Do not show clinic name or logo on
  the success page.
- On phone widths, render the form directly on a white page without a card
  surface. Do not show the review notice before submission. After a successful
  public submission, close the saving dialog, hide the form, and replace it
  with a compact, English-only on-page confirmation. Do not show clinic name or
  logo, a success modal, or the form again. An uncertain network result must
  retain the safe retry flow.
- Give each clinic a clinic-specific public intake link, resolved by the
  backend without trusting a client-supplied tenant ID.
- Store pending submissions only in the linked tenant's Clinic D1 database.
- Add clinic-authorized pending intake list and detail APIs and an atomic review
  transition that creates the official patient and medical record, allocates
  the patient number server-side, and records the intake as reviewed.
- Add Registered Patients and Pending Patients tabs to the Patient Record home.
  Keep the existing cohort filters in Registered Patients and show the pending
  intake table directly in its tab. Selecting Review opens the existing New
  Patient form with intake fields prefilled; window Back returns to the pending
  tab so staff can continue without a separate queue page.
- Preserve emergency contact relationship through public submission, pending
  storage, approval, patient storage, and patient record reads.
- Add a QR Code first-party app visible in Dock and Explorer under the existing
  `patient_record.access` capability. Present a polished clinic sharing page,
  provide a copyable public URL with copy feedback, and download a high-resolution
  QR poster guided by the supplied Sagun Dental reference. Include the current
  clinic's stored logo (with initials fallback), clinic name, scan-to-register
  headline and instructions, the QR generated from that clinic's real intake
  link, and the full form URL. Load the logo only through a bounded,
  clinic-authorized host media read. Keep the full page reachable in short app
  windows. Deliver the generated PNG through a narrow, trusted-host download
  bridge so the sandboxed app does not need browser download permission; offer
  a host-owned preview/save fallback when a fresh user gesture is needed.
- Integrate the feature branch with the latest `cloudfare-staging` through a PR
  after checks pass, then validate the staging Worker and database rollout and
  perform the separate manual staging frontend release.
- Update API contracts, Worker routes and authorization, additive Clinic D1
  migrations, browser app catalogue/static routes, and relevant documentation.

## Out of scope

- Creating official patient records or allocating patient numbers from the
  public route.
- Public access to pending records or cross-clinic intake visibility.
- Production deployment or promotion.

## Acceptance criteria

- [x] Each clinic link resolves to its tenant without trusting a supplied tenant
  ID; submissions and reads remain isolated to that clinic.
- [x] The public form renders only the agreed fields, requires full name and
  age, defaults sex to Male, and persists emergency contact name, relation, and
  phone.
- [ ] The public intake form follows the mobile-view visual language and remains
  usable on narrow screens.
- [ ] The public intake form displays the linked clinic's stored logo with an
  accessible fallback when no logo is available.
- [x] The clinic masthead and "Patient Registration Form" banner appear above
  the form; field labels are English-only and no clinic slogan is shown.
- [x] The intake screen follows the supplied modern registration-form layout,
  using its cropped header illustration and field icons with live clinic data
  and accessible, editable controls.
- [ ] Age and Gender share a row; Emergency Contact Name and Relation share a
  row, with Emergency Contact Phone on the next full-width row.
- [ ] At phone widths, the form content sits directly on a white page without a
  surrounding card surface.
- [ ] The public form uses a clear page hierarchy, legible labels and inputs,
  touch-friendly controls, and intentional loading and error states on both
  desktop and phone widths.
- [ ] After a confirmed save, show a compact English-only confirmation with a
  success illustration, receptionist-review guidance, a next-step panel, and a
  thank-you footer; keep the registration form hidden and omit clinic name/logo.
- [ ] The success screen retains its supplied illustration and visual details
  at a restrained scale, with readable live text and no clinic branding or
  Nepali copy.
- [ ] While a submission is pending, an accessible saving modal is shown. On
  confirmed success, it closes and the form is replaced by the in-page English
  confirmation. The pre-submit review notice is hidden. No success modal
  appears and the form is not left visible. Failed or uncertain saves preserve
  the existing error and safe retry flow.
- [x] Pending Patients uses the shared Patient Record table presentation for
  loading, error, empty, search, row actions, and pagination, with navigation
  handled by the app window's back control.
- [ ] Patient Record home uses Registered Patients and Pending Patients tabs;
  the pending table appears in the same workspace, and reviewing an intake then
  using the window Back control returns to the Pending Patients tab.
- [x] Public submission creates pending intake only; it does not create an
  official patient or consume a patient number.
- [x] Users with the existing Patient Record access capability can list and
  open pending intake for their clinic; users from other clinics cannot read
  it.
- [x] Opening pending intake prefills the existing New Patient workflow; staff
  can verify intake data and enter clinical data before final save.
- [x] Final approval creates the official patient and medical record, assigns
  the patient number server-side, preserves emergency contact relationship, and
  records the pending-to-approved transition safely.
- [x] The QR Code app appears in Dock and Explorer for the same capability and
  provides the clinic link and a rendered QR image.
- [ ] QR Code provides a clear copy-link action with confirmation and a
  professional, high-resolution registration poster based on the supplied
  reference, including the clinic's actual logo (or initials fallback), name,
  scan-to-fill instructions, full form URL, and the working QR code for that
  clinic's intake link.
- [ ] QR Code content, including the clinic link and flyer controls, remains
  reachable through the shared app scroll viewport when the window is shorter
  than the page.
- [ ] The flyer download produces a local PNG file through the browser's
  download behavior.
- [ ] The QR app sends its PNG through the authenticated app bridge; only the
  QR app can request this operation, and the host validates the image and
  filename before downloading or previewing it.
- [ ] The QR flyer can be saved from the host context without granting browser
  download permission to all sandboxed app frames, with clear feedback for
  direct download and preview/save fallback.
- [ ] The QR app reads the clinic logo through the bounded host media channel
  under `patient_record.access`; a missing logo falls back cleanly without
  preventing QR generation or download.
- [x] Relevant contracts, migrations, catalogue/static routing, documentation,
  and implementation evidence are included.
- [x] The feature was merged to `cloudfare-staging` after the local checks;
  the Worker and database workflow succeeded, then the separate staging
  frontend release succeeded and was smoke-checked.
- [ ] Patient Record and QR Code start successfully through the trusted app
  runtime in a signed-in clinic session.
- [ ] Complete authenticated clinic UI acceptance for the QR link, patient
  intake submission, pending review, and approval into Patient Record.

## Impact and dependencies

- Frontend: Browser Edition Patient Record app and first-party QR Code app.
- Backend/API: Platform Worker public intake routing and authenticated review
  operations.
- Data/migrations: Additive Clinic D1 pending-intake table and emergency-contact
  relationship column; platform metadata stores only clinic-link resolution
  data.
- Authorization/security: Public writes are limited to pending intake;
  authenticated list/read/approval uses the same `patient_record.access`
  capability and existing clinic actor resolver. Patient data stays in Clinic
  D1.
- Operations/deployment: User subsequently approved the staging integration and
  release sequence. PR #67 was merged to `cloudfare-staging`; its Worker workflow
  applied the Control D1 migration, upgraded active Clinic D1 schemas, and
  deployed the Worker. PR #74 then merged the tabbed Patient Record and QR
  sharing UI; manual frontend workflow #43576964562 deployed it to staging
  Firebase Hosting. This follow-up changed no Worker or D1 schema. Production
  remains excluded.
- Documentation: Update architecture and browser workflow documentation for
  public link resolution, pending intake, and review/approval.
- Dependencies or decisions: Shared tracker issue
  [#66](https://github.com/Business-It-Partners/dental-saas/issues/66). User
  selected ticket counter 0035 and authorized implementation and feature-branch
  push after completion.

## Implementation plan

1. Add Clinic D1 storage and migration for pending submissions and emergency
   contact relationship; add platform link-key resolution metadata without
   storing patient data centrally.
2. Add public intake, public clinic-logo streaming, and authenticated
   pending-review/approval Worker routes, enforcing tenant binding, image
   validation, idempotency, and atomic official-patient creation.
3. Extend the Patient Record frontend for the shared-style pending table,
   prefilled review, medical details, and save; style the public intake page
   with the mobile-view visual language and clinic logo.
4. Add clinic link/QR management app to the first-party catalogue, Dock, Explorer,
   and static routes, including QR image download.
5. Integrate Registered Patients and Pending Patients as tabs in the Patient
   Record home, preserving the active tab when returning from review.
6. Polish the QR Code sharing page, add copy feedback, and create a branded,
   high-resolution QR poster with the current clinic logo and real intake link.
7. Show an accessible saving dialog during submission, then replace the form
   with an in-page review-pending confirmation after a confirmed save; preserve
   safe handling of uncertain saves.
8. Update relevant docs and record actual implementation/verification evidence.

## Verification

- `npm run check --workspace @dentmitra/platform-worker` — passed.
- `npx tsc -p apps/clinic-web/browser-edition/apps/dental-apps/company.dental.qr-code.m17/tsconfig.json --noEmit` — passed.
- Browser Edition Patient Record, QR Code, and Work Entry targeted bundles — passed. Vite emitted `use client` and sourcemap warnings while building these browser-edition bundles.
- `node --check` for the public intake script and generated Patient Record, QR Code, and Work Entry scripts — passed.
- `git diff --check` — passed.
- `npm run build:staging` — passed after merging the latest staging branch.
- `npm run lint` — passed after merging the latest staging branch.
- `npm run typecheck` — passed after merging the latest staging branch.
- Follow-up local UI/backend changes: `npm run typecheck`, `npm run lint`,
  `npm run build:staging`, and the targeted Patient Record browser bundle build
  passed. `node --check apps/clinic-web/browser-edition/patient-intake.js` and
  `git diff --check` passed. The targeted browser build emitted existing Vite
  `use client` and sourcemap warnings.
- PR #71 merged to `cloudfare-staging` as `14c8d71`. Worker workflow
  [#43573898032](https://github.com/Business-It-Partners/dental-saas/actions/runs/43573898032)
  succeeded, including Worker checks/tests, Control D1 migration step, active
  Clinic D1 upgrades, and Worker deploy. `/health` returned
  `environment: cloudfare-staging`, `status: ok`. Frontend workflow
  [#43574015909](https://github.com/Business-It-Partners/dental-saas/actions/runs/43574015909)
  succeeded. Live Patient Record and public-intake HTML/JS/CSS returned HTTP
  200 and contained the updated UI markers. The public intake assets initially
  had Firebase's one-hour default cache lifetime. PR #72 added explicit
  revalidation headers, and frontend workflow
  [#43574392483](https://github.com/Business-It-Partners/dental-saas/actions/runs/43574392483)
  succeeded. Live checks confirmed `/patient-intake.html` returns
  `Cache-Control: no-store`; the intake JS/CSS and Patient Record app assets
  return `Cache-Control: no-cache` and HTTP 200. The deployed Patient Record
  bundle contains the table UI changes and no duplicate in-page back button.
- `npm test` — passed after updating the patient-care test expectations for
  nullable emergency-contact relation and the pending-intake approval argument
  (Clinic Web: 107 tests; Platform Worker: 477 tests).
- GitHub Worker deployment run [#43567365317](https://github.com/Business-It-Partners/dental-saas/actions/runs/43567365317)
  — passed, including Control D1 migration, active Clinic D1 schema upgrades,
  and Worker deploy.
- Deployed Worker `/health` — returned `environment: cloudfare-staging`,
  `status: ok`.
- GitHub frontend deployment run [#43567553403](https://github.com/Business-It-Partners/dental-saas/actions/runs/43567553403)
  — passed; hosted root, QR app page/bundle, Patient Record bundle, and public
  intake page returned successfully. The public form serves the agreed fields.
- Latest QR usability fix: the app now uses the shared `StandardPageScroll`
  viewport, and the flyer is delivered as a PNG Blob URL. QR TypeScript check,
  QR Code 1.0.2 bundle build, `npm run build:staging`, and `git diff --check`
  passed. PR #76 merged as `a53c594`; frontend workflow
  [#43578162277](https://github.com/Business-It-Partners/dental-saas/actions/runs/43578162277)
  succeeded. Live QR JavaScript and CSS returned HTTP 200 with `no-cache`; the
  served assets contain the scroll viewport and Blob download code. Interactive
  browser verification of scrolling and a completed download remains pending.
- QR host-download follow-up: targeted QR Code 1.0.3 bundle build, QR TypeScript
  check, full `npm run typecheck`, `npm run lint`, `npm run build:staging`,
  `node --check apps/clinic-web/browser-edition/main.js`, and `git diff --check`
  passed. The QR bundle includes the host handoff; Browser Edition staging
  output contains all 85 allowlisted files. No Worker or D1 source changed.
- Local intake UI review: inspected the form in the phone-sized preview and at
  1280×850 desktop width. No new intake was submitted. The expanded,
  reference-led confirmation view still needs visual acceptance without
  creating a test patient. `git diff --check` passed for the previous local
  edits; the broader test suite was not run.
- 2026-11-14 — Reopened as In Progress after staging review confirmed that the
  PNG is created but the QR app's `blob:null` download link is blocked by its
  sandbox. Implementing a QR-only host download bridge with bounded PNG and
  filename validation plus a host-owned save fallback; no Worker or D1 changes.
- 2026-11-14 — Verification: added the QR-only validated host download handoff,
  direct top-level download with a host-owned preview/save fallback, and clear
  status feedback. Local QR build, type checks, lint, staging build, JavaScript
  syntax check, and whitespace check passed. PR, merge, staging deployment, and
  an actual signed-in browser download acceptance remain.
- Follow-up frontend deployment run [#43568992116](https://github.com/Business-It-Partners/dental-saas/actions/runs/43568992116)
  — passed after PR #68. Hosted Patient Record and QR Code entries, scripts, and
  styles match their SHA-256 manifests and rebuilt local files.
- App catalog validation — passed; QR Code is present in first-party apps.
- The corrected app files are deployed. Signed-in visual acceptance of both
  app launches and the full clinic intake/review/approval workflow remains.
  No intake or test patient data was submitted to a tenant database.

## Delivery record

- Code status: Prior QR download fix is deployed; public-intake confirmation
  and phone-layout refinements are in progress locally
- Branch: `feature/DEN-0035-public-intake-confirmation`
- Implementation commits: `a43db2d` (`feat(patient-intake): add clinic QR intake workflow`), `9914eae` (tabbed review and QR sharing follow-up)
- Pull request: [#67](https://github.com/Business-It-Partners/dental-saas/pull/67) — merged
- Startup fix: commit `f17f4c4`; [PR #68](https://github.com/Business-It-Partners/dental-saas/pull/68) merged as `2ac150d`; frontend workflow #43568992116 succeeded.
- Staging UI and cache follow-ups: [PR #71](https://github.com/Business-It-Partners/dental-saas/pull/71) merged as `14c8d71`; [PR #72](https://github.com/Business-It-Partners/dental-saas/pull/72) merged as `4d2d2fe`. Worker workflow #43573898032 and frontend workflows #43574015909 and #43574392483 succeeded.
- Patient Record tabs and QR sharing follow-up: [PR #74](https://github.com/Business-It-Partners/dental-saas/pull/74) merged as `526e21e`; frontend workflow [#43576964562](https://github.com/Business-It-Partners/dental-saas/actions/runs/43576964562) succeeded.
- QR host-mediated download fix: [PR #78](https://github.com/Business-It-Partners/dental-saas/pull/78) merged as `77d69e8`; frontend workflow [#43581275772](https://github.com/Business-It-Partners/dental-saas/actions/runs/43581275772) succeeded. The live QR 1.0.3 assets include the host download bridge; interactive browser acceptance remains pending.
- Staging: Worker, Clinic/Control D1 schema, and frontend deployed successfully
- Production: Not requested / Not deployed

## Status history

- 2026-11-14 — Proposed: scope recorded on shared GitHub tracker as issue #66.
- 2026-11-14 — Ready: user approved implementation, local worktree delivery,
  and pushing the feature branch after completion; merge and deployment are
  excluded.
- 2026-11-14 — In Progress: implementation started on
  `feature/DEN-0035-clinic-public-intake` in the existing local worktree.
- 2026-11-14 — Verification: implementation and the checks above are complete;
  publishing the authorized feature branch remains.
- 2026-11-14 — Done: implementation commit `a43db2d` pushed to
  `origin/feature/DEN-0035-clinic-public-intake`. No PR, merge, migration, or
  deployment was performed.
- 2026-11-14 — Reopened as In Progress after the user expanded the approved
  scope to include the recommended staging integration and release sequence.
  Latest `origin/cloudfare-staging` was merged locally as `717402d`; required
  checks now pass. PR, staging rollout, and frontend release remain.
- 2026-11-14 — Verification: PR #67 merged as `fbd9ffb`; Worker and database
  workflow #43567365317 succeeded, Worker health returned `ok`, and frontend
  workflow #43567553403 succeeded. Hosted static routes were smoke-checked.
  Authenticated clinic workflow acceptance remains.
- 2026-11-14 — Reopened as In Progress after staging UI review found Patient
  Record rejected by the 1 MiB trusted-script limit (its deployed bundle was
  1,214,170 bytes) and QR Code rejected by the runtime app-ID allowlist; QR was
  also missing clinic session context. The hosted bundles and manifests matched
  the local assets. Fixed the script verification ceiling, added QR Code to the
  runtime app-ID and clinic-context allowlists, rebuilt both app packages, and
  generated the local staging site. Package hashes match their manifests and
  the staging output copies.
- 2026-11-14 — Verification: PR #68 merged as `2ac150d`; frontend-only workflow
  #43568992116 succeeded. Deployed Patient Record and QR Code app assets match
  their updated manifests. Signed-in launch and full intake/review/approval
  acceptance still need a clinic user session.
- 2026-11-14 — Reopened as In Progress after UI review found Pending Patients
  did not follow the Patient Record table layout and exposed a duplicate
  in-page back button. Scope expanded to align the pending queue with the
  shared patient table presentation, use the app window's history back control,
  apply the mobile-view visual language to the public intake form, and show
  each clinic's stored logo on that form. The public form should remain open and
  reset after a successful submission, with a visible saved confirmation.
- 2026-11-14 — Verification: aligned Pending Patients to the shared Patient
  Record table and window navigation, styled the public form with Mobile View
  theme tokens, added clinic-logo streaming through the clinic-specific intake
  key, and kept the form open with a blank reset and success confirmation after
  a save. Local typecheck, lint, staging build, targeted Patient Record bundle
  build, script syntax check, and diff whitespace check passed. Signed-in clinic
  acceptance remains outstanding.
- 2026-11-14 — Staging release: PR #71 merged as `14c8d71`; Worker workflow
  #43573898032 and frontend workflow #43574015909 succeeded. Worker health and
  live static asset checks passed. PR #72 then set explicit revalidation
  headers for the public intake HTML/CSS/JS; it merged as `4d2d2fe`, and
  frontend workflow #43574392483 succeeded. Live response checks confirmed the
  expected `no-store`/`no-cache` headers and HTTP 200 for the intake and
  Patient Record assets.
- 2026-11-14 — Reopened as In Progress after the user requested a top-level
  Registered Patients / Pending Patients tab layout and a more polished QR
  sharing page with a copyable clinic link and an instructional, branded QR
  flyer download. Implementation and staging release remain in progress.
- 2026-11-14 — Rebuilt Browser Edition Patients 1.0.5 and QR Code 1.0.1 bundles,
  then ran `npm run build:staging`; all 85 allowlisted Browser Edition files
  packaged successfully for `dental-managemetn-staging`. No backend or database
  source changed in this follow-up.
- 2026-11-14 — Verification: PR #74 merged and frontend release #43576964562
  succeeded. Live Patient Record and QR Code script requests returned HTTP 200
  with revalidation headers and the expected new UI markers.
- 2026-11-14 — Reopened as In Progress after the user reported that the QR Code
  app could not scroll to its lower controls and its flyer was not downloading.
  Fixing the shared page scroll integration and PNG download delivery.
- 2026-11-14 — Verification: PR #76 merged as `a53c594`; frontend deployment
  #43578162277 passed and live QR assets returned HTTP 200 with revalidation
  headers. The Playwright browser executable is unavailable in this session, so
  interactive scroll/download verification remains outstanding.
- 2026-11-14 — Staging release: PR #78 merged as `77d69e8`; frontend workflow
  #43581275772 succeeded. Live staging QR Code 1.0.3 and host assets returned
  HTTP 200 with the QR-only download bridge and preview/save fallback markers.
  Signed-in browser download acceptance is still pending.
- 2026-11-14 — Reopened as In Progress after the user requested a poster-style
  registration image based on the supplied reference and accessible saving and
  success modals on public intake submission. The poster will use the current
  clinic logo through the bounded authenticated media host, with a fallback;
  no Worker or database change is expected.
- 2026-11-14 — Implemented the 1200×1800 branded PNG poster with the clinic's
  current logo (initial fallback), real clinic-specific QR, scan instructions,
  and full URL. The existing trusted host download bridge handles the poster.
  Added accessible saving and success dialogs to public intake; successful
  submissions reset the form and leave it ready for another patient. Reduced
  motion now disables the saving spinner animation. QR TypeScript check,
  full typecheck, lint, staging frontend build, intake/media script syntax
  checks, and `git diff --check` passed. Only browser acceptance requires a
  signed-in staging clinic session; no Worker or D1 source changed.

- 2026-11-14 — Staging release: QR poster and saving/success dialogs merged by [PR #79](https://github.com/Business-It-Partners/dental-saas/pull/79) as `2d1cf72`; frontend deployment [#43584119653](https://github.com/Business-It-Partners/dental-saas/actions/runs/43584119653) succeeded. Five hosted QR/intake JS, CSS, and HTML assets returned HTTP 200 with SHA-256 hashes matching the local staging build. Intake HTML uses `no-store`; intake/QR assets use `no-cache`. No Worker or D1 changes were included. Signed-in interactive download, form submission, pending review, and approval acceptance remain to be confirmed; no test patient submission was made.
- 2026-11-14 — Visual review found the poster instruction text used centered alignment with a left-edge draw coordinate, causing it to clip left and leave excess space on the right. Moved its anchor to the card center and rebuilt QR Code as version 1.0.5. Typecheck, lint, staging build, generated-script syntax, and whitespace checks passed. PR #81 merged as `c7196a0`; staging frontend workflow #43585002096 succeeded. The hosted QR JavaScript and HTML return HTTP 200, use `no-cache`, and match the local build hashes.
- 2026-11-14 — Reopened as In Progress after the user requested that successful
  public intake replace the form with an in-page approval-pending message, and
  asked for a cleaner white phone layout, a page-first heading, bilingual
  English/Nepali field labels, and specific Age/Gender and emergency-contact
  field rows. Implementing locally on
  `feature/DEN-0035-public-intake-confirmation`; no push or deployment is part
  of this change.
- 2026-11-14 — Follow-up clarification: remove the review notice from the form
  before submission. After success, show the English submission/review message
  followed by Nepali and keep the form hidden.
- 2026-11-14 — Follow-up: polish the public intake experience to a production
  quality standard. Updated the white page layout, typography, touch targets,
  bilingual labels, loading feedback, and inline success presentation locally;
  no patient submission, push, or deployment was performed.
- 2026-11-14 — User supplied a branded success-screen reference. Reworked the
  post-save state locally with clinic identity, a dental registration success
  illustration, English then Nepali review guidance, a next-step panel, and a
  clinic-name footer. No additional intake was submitted.
- 2026-11-14 — Refined the confirmation to match the reference's typography
  scale and layout. Added exact pixel-cropped illustration, logo fallback,
  info/tooth marks, corner decoration, and footer waves as allowlisted assets.
  Loaded Open Sans, Noto Sans Devanagari, and Dancing Script; the source PNG
  contains no font metadata, so those families are a visual match rather than
  an asserted recovery of the original font files. Kept all text live and the
  clinic name/logo dynamic. No new intake was submitted, and nothing was
  pushed or deployed.
- Local verification: `git diff --check` passed. Restarted the localhost:3003
  staging-flavor server to load the new static asset allowlist; the intake
  HTML/CSS/JS and all six image assets return HTTP 200. No test suite was run.
- 2026-11-14 — Removed the reference slogan from the success-page clinic header
  per user direction; the header retains the clinic logo and dynamic clinic
  name only. `git diff --check` and local HTTP 200 checks passed for the intake
  HTML/CSS/JS and all six image assets. No test suite, new patient submission,
  push, or deployment was performed.
- 2026-11-14 — Reworked the intake-form view toward the supplied modern form
  reference: clinic masthead and tagline, illustrated title banner, extracted
  field-icon art, emergency-contact divider, prominent submit button, and
  privacy footer. The fields remain live, clinic data stays dynamic, the
  success screen keeps its no-tagline header, and the phone layout remains
  white and cardless. Added reference crops as local static assets; no patient
  submission, push, or deployment was performed.
- 2026-11-14 — Follow-up sizing/layout: reduced input control heights and label
  typography. Moved each field icon inside its bordered control, directly before
  the hint text, while keeping the label above. Kept age/gender and emergency
  name/relation paired as requested. Browser visual review remains in progress;
  no patient submission, push, or deployment was performed.
- 2026-11-14 — Follow-up: removed the icon from the Emergency Contact section
  heading and left-aligned that heading. Field icons stay inside their input
  controls.
- 2026-11-14 — Removed the clinic slogan from the intake header too; the header
  now shows only the clinic mark and dynamic clinic name.
- 2026-11-14 — Removed Nepali parenthetical translations from the form field
  labels, kept the success state bilingual, and slightly reduced input hint
  text size. Added a dedicated divider above the left-aligned Emergency
  Contact heading with an English optional cue.
- Local preview server was stopped; restarted the staging-flavor server on
  localhost:3003 and verified the form loaded in a new preview tab. The existing
  browser error tab could not be reloaded by automation, so it may need a manual
  refresh. No patient data was submitted; no push or deployment occurred.
- Local verification: the staging-flavor preview shows the section heading
  left-aligned with no leading icon; field icons render inside the smaller
  controls before their hints. `git diff --check`, the intake script syntax
  check, and HTTP 200 checks for the page, stylesheet, script, and reference
  assets passed. No patient data was submitted; no push or deployment occurred.
- 2026-11-14 — Removed the blocking “Loading the clinic form…” placeholder so
  the form renders immediately from the page markup while the clinic context
  request verifies the link in the background. The submit action stays disabled
  until the clinic is verified; the clinic name and logo update once context is
  available. Reduced the submit control's height and icon/text scale by about
  10% while keeping a 56px mobile tap target. No patient data was submitted;
  changes remain local with no push or deployment.
- 2026-11-14 — Local staging build (104 Browser Edition files), typecheck, lint,
  script syntax, and whitespace checks passed. Commit `e820272` was pushed on
  `feature/DEN-0035-public-intake-confirmation`; PR #85 targeted
  `cloudfare-staging`, was merged as `8167525`, and staging frontend deployment
  #43597464044 succeeded. The hosted root and public intake page returned HTTP
  200. Android/iPhone installation acceptance remains outstanding.
- 2026-11-14 — User-requested follow-up: simplify the post-save confirmation by
  reducing illustration, typography, panel, and footer sizes; remove Nepali
  copy and clinic name/logo. Implementing on
  `feature/DEN-0035-intake-success-page`; no test patient submission will be
  made.
- 2026-11-14 — Implemented the compact success layout: reduced the illustration,
  headline, message, next-step panel, footer tooth, and waves; removed Nepali
  paragraphs, clinic identity, and clinic-specific browser title from the
  success state. A local static-state visual preview at 390×844 and 1365×900
  showed no clinic name/logo and a reduced layout. `npm run build:staging`,
  intake JavaScript syntax check, and `git diff --check` passed. No test patient
  submission was made; this follow-up still needs PR merge and staging release.

## Completion

- Remaining: confirm QR scrolling and image download in a signed-in staging
  session, then complete intake/review/approval acceptance. No test patient
  submission was made. Production remains excluded.
