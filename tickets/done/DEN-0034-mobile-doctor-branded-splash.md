# DEN-0034 — Add Sajilo Dental mobile entry flow

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-13 |
| Updated | 2026-11-13 |

## Problem

The mobile view currently displays generic loading text while its module and saved doctor session initialize. When a doctor is signed out, it also lacks the staged brand-welcome-to-sign-in flow the user wants for mobile.

## Desired outcome

The mobile view opens on a brief, full-screen Sajilo Dental brand splash while the saved session is checked. A restored doctor goes directly to Home; a signed-out doctor sees a branded welcome screen with Continue, followed by an account screen with Login and Create Account tabs. Login retains email/password sign-in; Create Account exposes the doctor-profile fields shown in the supplied reference and uses the existing registration flow.

## Scope

- Reuse the official Sajilo Dental tooth mark and wordmark treatment from the Browser Edition.
- Show a centered tooth icon and “Sajilo Dental” on a mobile full-screen brand surface while the mobile module loads and the saved doctor session is checked. Match the Browser Edition's existing dark blue/teal splash background and center lockup, with “Sajilo” and “Dental” stacked on separate lines.
- Keep the mobile splash visually limited to the tooth mark and two-line brand name; omit the tagline, progress indicator, and session-check message.
- For a signed-out doctor, match the supplied Uber Eats welcome-page composition closely: a full-bleed dental collage image, a simple two-line Sajilo Dental wordmark at the upper left, and a compact white bottom panel with “Get started with Sajilo Dental” and one violet Continue action. Generate and add a new vertical 9:16 dental image for this page; do not show the tooth mark on the welcome page.
- Continue opens a full white sign-in page that adapts the supplied Uber Eats login layout to Sajilo Dental: a compact tooth-mark/wordmark header, a brief welcome heading and sign-in explanation above compact labeled email/password fields, a strong full-width Continue button, and a simple account-recovery link. Do not use an inset card or a back-arrow control. Keep only email/password authentication; omit phone, social-provider, and legal copy.
- Place equal-width Login and Create Account chips immediately after the sign-in explanation. Selecting either chip changes the visible form and selected state without leaving the full white branded page.
- Keep the Login tab's existing email/password form and account-recovery link. In Create Account, show the existing doctor-registration fields: Full name with a Dr. prefix, Email, Date of birth, Years of experience, and Create a password with a Show control. Use Sajilo's visual styling and the existing account/profile submission behavior.
- Use the clinic filter chip's violet as the primary accent on the welcome Continue action and account tabs/actions; do not use green for these controls.
- Show login and account-creation progress as a centered circular spinner inside the active submit button; do not cover the form with a loading popup.
- Use a Bikram Sambat date picker for Date of birth, matching the clinic finance date convention. Convert the chosen BS date to Gregorian ISO `YYYY-MM-DD` before calling the existing doctor-profile API; keep storage and Worker contracts unchanged.
- Refine sign-in spacing, readable label sizing, and vertical grouping so the brand, welcome copy, fields, primary action, and recovery link form a clear hierarchy without adding filler content.
- Keep the splash brief and free of the desktop tagline, sound control, phone-number/social sign-in options, and extra visible loading copy.
- Preserve accessible session-check status and the existing timeout/error fallback to sign-in.
- Continue in the current local checkout and branch as explicitly requested; do not create a second worktree. No remote updates or deployment.

## Out of scope

- Desktop Browser Edition splash redesign.
- Changes to the existing authentication provider or doctor-profile API contract.
- Adding sound, onboarding steps, or additional sign-in methods.
- Changes to Home or other mobile modules beyond startup and signed-out presentation.

## Acceptance criteria

- [x] The Mobile View's initial module-loading and saved-session-check states show the official tooth mark and two-line “Sajilo Dental” lockup over the same dark blue/teal background as the Browser Edition splash.
- [x] A restored doctor transitions directly to Home; a signed-out doctor transitions to the branded welcome screen.
- [x] The welcome screen follows the supplied reference composition, uses the new generated 9:16 dental image, displays only a text Sajilo Dental wordmark at upper left with no tooth icon, and has the compact white “Get started with Sajilo Dental” panel with violet Continue arrow; Continue opens sign-in.
- [x] Login and Create Account chips appear after the sign-in explanation, with clear selected states and the corresponding form shown when selected.
- [x] Login keeps the email/password fields, Continue, and account-recovery link; no alternate sign-in methods appear.
- [x] Create Account shows Full name with a Dr. prefix, Email, Date of birth, Years of experience, and Create a password with a Show control, using Sajilo styling on the full white page.
- [x] The Date of birth control selects and displays Bikram Sambat dates; the existing API receives the equivalent Gregorian ISO date.
- [x] Welcome and account actions use the clinic-chip violet accent, and login/create-account progress stays inside the active button without a blocking popup.
- [x] The existing account/profile creation handler remains connected to Create Account; do not create a test account during preview verification.
- [x] The account screen follows the supplied layout on a full white page with no inset card or back arrow; a compact Sajilo Dental intro sits above the account tabs and form.
- [x] Sign-in spacing and typography create a clear brand, intro, form, primary-action, and recovery hierarchy with comfortable mobile touch targets.
- [x] The mobile splash contains only the tooth mark and two-line brand name; no slogan, sound toggle, progress indicator, or visible loading copy appears.
- [x] Existing saved-session timeout/error handling and email/password sign-in behavior remain intact; authentication backend behavior is unchanged.
- [x] The splash respects safe viewport sizing and reduced-motion preferences.
- [x] Local staging-flavor browser preview and relevant syntax/diff checks pass; no remote changes occur.

## Impact and dependencies

- Frontend: `apps/mobile-view/` and the Browser Edition mobile boot placeholder styles/markup.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: No authentication state or authorization behavior changes.
- Operations/deployment: Local only; no deployment requested.
- Documentation: Mobile-view README and this ticket.
- Dependencies or decisions: Existing official mark at `/assets/sajilo-dental-mark.svg`; user approved DEN-0034 and requested continuing in the current checkout without another worktree.

## Implementation plan

1. Replace the mobile boot placeholder and saved-session loading state with the Sajilo Dental lockup.
2. Add the signed-out welcome step with a generated vertical 9:16 dental hero, text-only two-line wordmark, and compact welcome panel.
3. Add Login/Create Account tabs and expose the existing styled doctor-registration form and submission handler.
4. Verify the tab switching and both forms in the local staging-flavor browser without creating an account; keep desktop startup unchanged.
5. Record actual local evidence and do not deploy.

## Verification

The local staging preview at http://localhost:3003/ was refreshed in the existing browser tab. Continue opened the account page; the Login and Create Account tabs displayed their matching forms, and the Create Account tab showed the doctor fields including the BS date control. Opening the date field displayed the Bikram Sambat month/year selectors and calendar grid, with future dates disabled. The selected BS date is converted by the shared calendar utility to a Gregorian ISO date in the existing hidden dateOfBirth field; the existing POST profile handler still reads that field. No DOB, credentials, or profile data were entered or submitted, and no account was created.

The welcome Continue button, selected account tab, text accents, focus states, and submit CTAs use the clinic-chip violet (--primary: #5448EE). Login and account-creation handlers now place a centered spinner in the active button and no longer invoke the blocking auth-loading popup. The session-check splash remains separate. The local view is left on the blank Create Account form with the calendar closed. node --check apps/mobile-view/main.js and git diff --check pass. No remote changes, commit, or deployment occurred.

## Delivery record

- Code status: Implemented and verified locally; not deployed
- Commits:
- Pull request:
- Staging: Not requested / Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-11-13 — Proposed: recorded the user-approved mobile Sajilo Dental startup splash request.
- 2026-11-13 — Ready: user approved implementation under DEN-0034 and specified continuing in the current checkout without another worktree.
- 2026-11-13 — In Progress: began implementation in the existing local checkout.
- 2026-11-13 — Scope refined: after the splash, signed-out users see a Sajilo Dental welcome screen and tap Continue to reach the email/password sign-in page; omit the Register page/action for now and do not deploy.
- 2026-11-13 — Verification: startup, signed-out welcome, Continue, sign-in controls, and return navigation reviewed in the local staging-flavor browser; syntax and whitespace checks passed.
- 2026-11-13 — Done: requested local mobile entry flow is implemented and verified. No deployment or remote changes.
- 2026-11-13 — Reopened under the same ticket after the user refined the splash design; implementation continued in the existing local checkout.
- 2026-11-13 — Scope refined: the mobile splash should use the same dark Browser Edition background and centered tooth mark as the existing default screen, with Sajilo/Dental on two lines and no other visible content. User approved implementation in the current checkout.
- 2026-11-13 — Refined the mobile splash to reuse the Browser Edition dark gradient and decorative background, stack the brand name on two lines, remove entry animation so the name is present immediately, and hold the splash briefly on fast session checks.
- 2026-11-13 — Verification: live staging preview styles confirmed at 388 × 840 CSS pixels; syntax and diff checks passed. No deployment or remote changes.
- 2026-11-13 — Done: refined mobile splash verified in the local staging checkout. No commit, remote update, or deployment.
- 2026-11-13 — Reopened: the welcome/onboarding screen needs a closer match to the supplied Uber Eats composition, including a newly generated vertical dental hero image, two-line wordmark without the tooth icon, and a compact Continue panel. User requested local-only staging preview; no deployment.
- 2026-11-13 — Implemented and verified: generated and routed the 9:16 dental hero image, replaced the welcome-only icon badge and marketing copy with the reference-style wordmark/panel, and checked Continue/Back in the local staging mobile preview. Syntax and diff checks passed; no remote changes or deployment.
- 2026-11-13 — Done: DEN-0034 welcome-screen refinement was complete in the current checkout.
- 2026-11-13 — Reopened: user requested the email/password sign-in page be restyled to match the supplied Uber Eats login reference while preserving only email/password authentication and existing local-only staging workflow.
- 2026-11-13 — Verification: updated the sign-in layout, confirmed Continue/Back navigation and the email/password-only control set in the local staging browser, and passed syntax, diff, and local route checks. No credentials were submitted and nothing was deployed.
- 2026-11-13 — Done: the mobile sign-in now follows the supplied reference layout with Sajilo's email/password flow. The local staging preview is left on sign-in; no commit, remote update, or deployment occurred.
- 2026-11-13 — Reopened: user asked to remove the inset sign-in card and back arrow, make the page itself white, and use the open upper area for a small Sajilo Dental intro above the email/password fields. Continue local-only in this checkout.
- 2026-11-13 — Verification: replaced the inset card and arrow with a full-white sign-in screen, added the Sajilo Dental intro, and confirmed the updated mobile preview plus staging runtime and syntax/diff checks. No credentials were submitted.
- 2026-11-13 — Done: updated sign-in changes are visible in the current local staging preview. No commit, remote update, or deployment occurred.
- 2026-11-13 — Reopened: user approved a spacing and hierarchy refinement to the same mobile sign-in page. Keep the full white surface, no back arrow, and email/password-only flow.
- 2026-11-13 — Refined the sign-in spacing and typography: separated the brand, intro, form, primary action, and recovery link; increased label/input readability and touch target heights. Refreshed the mobile staging tab and confirmed the requested sign-in controls and no back arrow or registration action. `node --check`, `git diff --check`, and local staging HTTP/runtime checks passed; no credentials were submitted.
- 2026-11-13 — Moved to Verification after implementation; checking recorded local evidence before closing the ticket.
- 2026-11-13 — Done: completed the sign-in hierarchy refinement and verified the local staging preview, controls, syntax, and diff. No credentials were submitted; no commit, remote change, or deployment occurred.
- 2026-11-13 — Reopened: user requested Login and Create Account tabs below the clinic-workspace sign-in explanation, retaining the current login form and exposing the reference's doctor-registration fields in Sajilo styling. Continue in the existing checkout and local staging preview; do not deploy or create a test account.
- 2026-11-13 — Scope refined: use the existing Bikram Sambat calendar convention for the registration date picker while converting to Gregorian ISO for storage/API; use the clinic-chip violet accent and inline button spinners instead of blocking auth-loading popups.
- 2026-11-13 — In Progress: implemented the BS picker using the finance calendar utility, preserved the Gregorian profile API field, applied violet to entry/auth actions, and replaced login/create-account loading overlays with in-button spinners.
- 2026-11-13 — Verification: local staging browser confirms the tabs, account form, and BS calendar; staging route, syntax, and diff checks pass. The form was not submitted and no account was created.
- 2026-11-13 — Done: the approved local auth-flow refinements are complete. The Create Account screen remains open in staging. No commit, remote update, or deployment occurred.

## Remaining work

- None for the approved local-only scope.
