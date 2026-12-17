# DEN-0027 — Implement V1 doctor profiles and Staff linking

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-12 |
| Updated | 2026-11-13 |

## Problem

The system has clinic-local doctor staff records and clinic-scoped User Management accounts, but it has no independent doctor-owned profile or way to associate that profile with a clinic's doctor staff record.

## Desired outcome

A doctor can create and sign into a personal profile from the mobile-view auth screen. A clinic admin can associate a matching profile with a local doctor staff record through the Staff module. An unmatched staff record can still be saved and linked later; the unmatched email entered for lookup is not saved on the staff row.

The detailed proposed design is in [Global Doctor Profile and Clinic Staff Linking](../../docs/architecture/global-doctor-profile-and-clinic-access.md).

## Scope

- Add doctor-profile registration and sign-in using Firebase Authentication and the existing Firebase project.
- Update the mobile-view registration form to collect email, full name, date of birth, experience years, and password; make sign-in use the same Firebase doctor identity.
- On successful sign-in, show the mobile-view interior with the saved doctor name in Home. The bottom navigation uses Profile in place of Earnings for this iteration; Earnings remains implemented but is not exposed in navigation.
- Add a Profile hub using the existing Home doctor avatar and display the profile name, sign-in email, and experience. Keep the email read-only because it is the Firebase sign-in identity used for clinic profile matching. Provide separate options for Edit profile, Salary slip history, and confirmed Log out.
- Open Edit profile as a separate page with back navigation. Allow a doctor to edit the profile name, date of birth, and experience. Use the Nepali calendar in the UI and store the selected date as the existing ISO Gregorian value in Control D1. Protect updates with the profile row version.
- Open Salary slip history as a separate page by reusing the existing Earnings history module; provide back navigation to Profile. Clear the Firebase session on confirmed Log out and return to Login.
- Add an authenticated `PATCH /v1/doctor/profile` operation for the editable fields. Keep it separate from clinic authorization and do not allow the doctor-profile email to change through this operation.
- Do not require email verification during V1 registration. Create an active profile after successful Firebase account creation and Worker validation.
- Store doctor profile data in Control D1, with the proposed doctor_profiles table.
- Add a doctor-specific Worker identity resolver that resolves Firebase UID to doctor_profiles and stays separate from clinic resolveClinicActor.
- Add the proposed doctor_clinic_staff_links table in Control D1, associating a profile ID with tenant ID and a clinic-local staff ID.
- In the Staff module, show a limited profile preview when a doctor email matches an existing profile.
- Recheck the match server-side when a doctor staff record is created or updated. Link immediately on a match and persist the normalized profile email; if unmatched, save with a null email and no link. The entered lookup email must not appear in the staff row, command receipt, or audit metadata.
- Limit profile matching and linking to authorized clinic staff managers and staff records of type doctor.
- Audit association creation, replacement, and revocation. Make link writes retryable without losing a successfully saved clinic staff record.
- Update the architecture and API documentation based on the implemented behavior.

## Out of scope

- Changes to clinic User Management, clinic login naming, or clinic workspace roles.
- Changing the Firebase sign-in email or updating linked clinic staff emails from the doctor Profile page.
- Email verification, invitations, or doctor acceptance of a clinic link.
- Doctor access to clinic or patient data, cross-clinic queries, clinical-work dashboards, or schedule planning.
- Cross-clinic or clinic-data authorization rules beyond storing the association.
- Production deployment or migration. Cloudflare staging deployment is authorized for the Worker and this ticket's Control D1 migration only; Browser Edition/mobile UI deployment is excluded and will remain local.

## Acceptance criteria

- [ ] A doctor can register and sign in with a personal email and password without an email-verification step.
- [ ] Registration shows a blocking loading modal; after success it shows a confirmation, signs out, and returns to Sign In with the registration email prefilled and password empty.
- [ ] A signed-in doctor returns to the existing interior after reopening the browser until they explicitly sign out; sign-out clears the persisted session.
- [ ] The bottom navigation shows Profile instead of Earnings. The Profile hub displays the same avatar as Home plus the doctor's name, read-only email, and experience; Edit profile, Salary slip history, and Log out are separate options.
- [ ] Edit profile and Salary slip history open separate pages with back navigation to Profile. Salary slip history reuses the existing doctor-scoped Earnings list.
- [ ] Profile edits update the doctor's name, date of birth, and experience with optimistic row-version conflict handling; the Nepali date picker sends the corresponding Gregorian ISO date to the Worker.
- [ ] Profile sign-out requires confirmation, clears the Firebase session, and returns to Login.
- [ ] `PATCH /v1/doctor/profile` authenticates the doctor profile identity, validates only the editable fields and row version, and does not change email or clinic-user authorization.
- [ ] Mobile-view registration collects the required doctor profile fields, and sign-in routes into the existing interior only after Worker profile resolution succeeds.
- [ ] The profile records the Firebase UID, normalized email, name, date of birth, experience years, status, and timestamps; no password is stored in D1.
- [ ] Profile email and Firebase UID uniqueness are enforced, and duplicate or inconsistent identities receive safe errors.
- [ ] Doctor-profile API requests resolve the profile by Firebase UID and do not use clinic_user authorization or create clinic_users rows.
- [ ] User Management behavior and clinic login records remain unchanged.
- [ ] A clinic staff manager entering an email for a doctor can see a minimal profile preview for an exact normalized email match. The preview omits date of birth, password, and Firebase UID.
- [ ] The Worker rechecks the match on save and links the clinic staff row to the stable doctor_profile_id without requiring invitation or acceptance.
- [ ] If no matching profile exists, clinic staff creation/update succeeds with `staff_profiles.email` null and leaves the staff row unlinked; the unmatched lookup input is not retained in receipts or audit metadata.
- [ ] If a match exists, the clinic staff row stores the normalized email from the matched doctor profile, not an untrusted browser value.
- [ ] Only staff_type doctor can receive a profile link.
- [ ] Changing or clearing a staff email cannot leave an active link to a mismatched doctor profile.
- [ ] The Worker verifies the tenant-local staff row exists and is a doctor before writing the central link.
- [ ] Link operations are audited and idempotently retryable across Clinic D1 and Control D1; a link-store failure does not lose the saved staff record or falsely report a completed link.
- [ ] No doctor-profile endpoint exposes clinic or patient work data in this ticket.
- [ ] Relevant documentation is updated, and proportionate local checks pass.
- [ ] The DEN-0027 Control D1 migration and latest Worker, including profile edits, are deployed to Cloudflare staging only; no frontend hosting deployment or production change occurs.
- [ ] The updated Browser Edition UI is available locally in staging flavor after backend deployment.

## Impact and dependencies

- Frontend: Doctor registration/sign-in/Profile surface and Staff form preview/link state.
- Backend/API: Doctor profile read/register/update endpoints and identity resolver; Staff preview and create/update linking behavior.
- Data/migrations: New Control D1 migration for doctor_profiles and doctor_clinic_staff_links. Clinic D1 staff_profiles remains unchanged unless implementation review identifies a concrete need.
- Authorization/security: Separate doctor-profile and clinic-user resolvers; staff.manage required for clinic lookup and linking. Email is not verified in V1, so the profile association must not grant clinic-data access.
- Operations/deployment: User explicitly authorized applying this ticket's additive Control D1 migration and deploying the Worker to Cloudflare staging. Do not deploy frontend hosting or touch production.
- Documentation: docs/architecture/global-doctor-profile-and-clinic-access.md and docs/architecture/authentication-and-authorization.md.
- Dependencies or decisions: Experience is stored as a whole number of years (0–80) in V1.

## Implementation plan

1. [x] Add Control D1 schema and repository/service operations for doctor profiles and links.
2. [x] Add Firebase-backed doctor registration/sign-in handling and a doctor-specific Worker resolver.
3. [x] Add the clinic-authorized Staff profile-match operation and integrate server-side matching with staff create/update.
4. [x] Add the Staff form preview and linked/unlinked states.
5. [x] Connect mobile-view auth to Firebase and the Worker while preserving its existing interior.
6. [x] Add audit events, idempotent retry behavior, documentation, and relevant local checks.
7. [x] Inspect Cloudflare staging migration history; apply only this ticket's pending migration, then deploy the staging Worker with the complete live binding manifest.
8. [~] Keep the local Browser Edition staging flavor running against the deployed staging Worker; do not deploy the frontend. (Server is running; authenticated integration acceptance remains.)

## Verification

- Worker type check: `npm run check` passed.
- Mobile source syntax: `node --check apps/mobile-view/main.js` passed.
- Mobile auth flow now uses a blocking modal for registration, login, session restoration, and sign-out. Successful registration signs out, shows confirmation, and returns to Sign In with the email prefilled. Firebase local persistence restores the profile after reopening; a Sign out action clears it.
- After this local UI update, `node --check apps/mobile-view/main.js` and `git diff --check` passed. Browser Edition root and mobile assets returned HTTP 200 at `http://localhost:3003/`.
- Profile UI is visible in the authenticated local browser preview: Home avatar, doctor name, immutable sign-in email, Nepali birth date, and experience render; Edit profile opens the name/date/experience fields and the Bikram Sambat picker; Sign out opens a confirmation dialog. The preview was left signed in without submitting profile edits. The Worker endpoint is deployed; the Browser Edition/mobile UI remains local.
- Latest local checks after the Profile change: Worker `npm run check` passed; `node --check apps/mobile-view/main.js` passed; `git diff --check` passed. No test suite was run.
- Staging PR #65 merged at `7d76cf8f8b8f5a944421b1de5114e3a25e47ca8d`; workflow run 43479945730 passed, including CI Worker checks/tests and deployment. Worker version `f8fc0e43-e29d-430d-8226-b92e11481633` is live. `/health` returned 200, and unauthenticated GET and PATCH `/v1/doctor/profile` each returned 401 `doctor_auth_required`. No live profile update was submitted.
- Staff UI: the single-app Browser Edition build completed and emitted updated Staff assets. Existing bundler warnings about `use client` directives were non-fatal.
- Whitespace validation: `git diff --check` passed.
- Control D1 migration history was checked before applying; `0015_doctor_profiles_and_clinic_staff_links.sql` was the only pending migration and applied successfully to Cloudflare staging on 2026-11-12.
- Browser Edition staging server started on `http://localhost:3003/`; static app, Staff bundle, mobile source, and runtime configuration returned HTTP 200. The mobile sign-in screen loaded in the local browser.
- No test suite was run.
- `npm run deploy` stopped before deployment because its wrapper requires `CLOUDFLARE_ACCOUNT_ID`, `CONTROL_D1_DATABASE_ID`, and a restricted `CLOUDFLARE_PROVISIONER_API_TOKEN` that are not present in this shell. Wrangler OAuth itself is logged in with Worker and D1 write access. Following the existing local-Wrangler staging precedent, a read-only Wrangler query generated the complete manifest (Control D1, both active staging Clinic D1 bindings, and all five configured R2 buckets); the dry run showed the expected bindings.
- Deployed `dentmitra-api-cloudfare-staging` through local Wrangler on 2026-11-12, version `d74778d5-1a03-4e69-a179-90e59607ef72`, at `https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev`. `/health` returned `200` with `cloudfare-staging` / `ok`; unauthenticated `GET /v1/doctor/profile` returned `401 doctor_auth_required`, and unauthenticated Staff profile-match returned `401 clinic_auth_required`.
- Post-deploy Control D1 migration check reported no migrations to apply. No authenticated profile creation, staff link write, clinic data write, frontend hosting deploy, or production change was performed.

## Delivery record

- Code status: Existing profile and staff-linking implementation plus the Profile update endpoint are deployed; the Profile UI remains local
- Commits: Profile endpoint commit `07b50f4` merged through staging merge commit `7d76cf8`
- Pull request: [#65](https://github.com/Business-It-Partners/dental-saas/pull/65), merged
- Staging Worker: Version `f8fc0e43-e29d-430d-8226-b92e11481633`; health returned 200 and unauthenticated profile GET/PATCH returned 401
- Staging Control D1: migration 0015 applied on 2026-11-12
- Staging frontend: Remains local at `http://localhost:3003/`; hosting deployment excluded
- Production: Not requested / Not deployed

## Status history

- 2026-11-12 — In Progress: implementation resumed on `cloudfare-staging`. User authorized only the Worker and this ticket's Control D1 migration to Cloudflare staging; UI remains local. Unmatched Staff lookup emails must not be persisted.
- 2026-11-12 — Implementation: added Firebase-backed doctor profiles, separate Worker identity resolution, Staff profile preview and server-side linking; built the local Staff bundle and applied the only pending migration (0015) to staging.
- 2026-11-12 — Staging release: repository wrapper could not run because its separate restricted API token was absent. Reproduced the documented local Wrangler approach with a read-only live tenant-binding query, complete-manifest dry run, and successful staging deployment. Health, unauthenticated route guards, and migration state verified. No production or frontend hosting change.
- 2026-11-12 — Mobile auth refinement: added blocking auth progress modal, post-registration sign-in handoff with prefilled email, local-session restoration, and explicit sign-out. Local syntax and whitespace checks passed; no test suite or frontend deployment was run.
- 2026-11-13 — Profile navigation was considered, then removed at the user’s direction; Sign out stays on Home with its confirmation modal.
- 2026-11-13 — User changed the Profile navigation direction: replace Earnings with Profile, show the existing doctor avatar and account details, allow editing name/date of birth/experience, and move confirmed sign-out to Profile. Email stays read-only to protect the Firebase identity and clinic-profile links. User explicitly requested deployment of the updated Worker to Cloudflare staging; frontend hosting and production remain excluded.
- 2026-11-13 — Profile update endpoint merged through PR #65 and deployed to Cloudflare staging. CI checks/tests passed; health and unauthenticated doctor-profile GET/PATCH guards returned expected responses. Profile UI is available in the local preview; no live doctor profile was edited.
- 2026-11-14 — User approved a Profile hub redesign: show avatar, name, email, and experience in the summary; open Edit profile and Salary slip history as separate pages with back navigation; keep confirmed sign-out as its own action. The doctor summary is stacked vertically in that order. Edit profile and Salary slip history now use the full-width sticky detail app bar with back navigation, and their bottom navigation is hidden. The eyebrow labels were removed from these subpage titles. Local whitespace validation passed; browser visual review was unavailable because the Playwright Chromium binary is not installed. Implemented locally, reusing the existing Earnings history screen; no frontend deployment or live profile edit performed.

## Remaining work

- Complete an authenticated profile-save acceptance using a designated test identity. Do not modify the signed-in doctor's live profile as a deployment smoke test.
- Complete authenticated staging acceptance for doctor registration/login and Staff profile matching/linking using a designated test identity; no profile or clinic records were created during this deployment check.
- Keep the local Browser Edition staging server running; do not deploy frontend hosting or touch production.
