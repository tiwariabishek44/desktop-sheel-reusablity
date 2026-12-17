# Mobile View

This workspace owns the narrow-screen interface selected by the Dental SaaS
Browser Edition at widths up to 760px. It is served from the same site origin
under `/mobile-view/`; users keep the same root URL on desktop and mobile.

The login and registration forms use Firebase Authentication and the doctor
profile Worker endpoint in connected flavors. Registration collects the
doctor's name, email, date of birth, experience years, and password; email
verification is not required in V1. The Worker stores profile details in
Control D1 and never receives or stores the password. After registration, the
doctor is signed out and returned to Sign In with the email prefilled. Firebase
local persistence restores a signed-in doctor after the browser is reopened.
The Home header stays focused on the signed-in doctor and clinic context. The
Profile page reuses the Home avatar, shows the doctor name, sign-in email, date
of birth, and experience, and allows editing the name, date of birth, and
experience. The sign-in email is read-only. Profile date entry uses the Nepali
calendar and sends an ISO Gregorian date to the Worker. Sign out is available
from Profile and requires confirmation. The Home dashboard also shows selected-clinic counts
for today and a readable upcoming agenda. If the browser cannot retain local sign-in
state, authentication fails with a clear message instead of silently falling
back to a session-only login. The mobile screen waits for its stylesheet before
showing content, and a downward pull from the top of the view reloads the page.
Home, Schedule, Cases, and Profile also provide a top-right refresh action that
refetches the visible page's data without reloading the site. Schedule refresh
preserves the selected clinic; Cases and Patients preserve their current clinic
and filters while returning refreshed lists to their first page.
Saved-session checks time out with a retry message instead of leaving the
loading dialog open indefinitely.

The mobile entry flow now shows a Sajilo Dental splash while the saved session
is checked, then a branded welcome screen for signed-out doctors, followed by
Login and Create Account tabs.

The welcome screen, sign-in screen, and doctor Profile include an Install
Sajilo Dental action. If the browser exposes a native install prompt, tapping
the action opens that browser confirmation immediately; the user must confirm
there. If no prompt is available, or the user dismisses it, the action opens
the shared install guide using the existing Case Detail app bar and
back-button pattern. Android Chrome and Brave may offer the native prompt or
manual Install app/Add to Home screen menu steps. On iPhone, use Safari's Share
menu and Add to Home Screen; older iOS versions may require scrolling
the Share menu, and Safari is the fallback when another browser does not offer
the action. Some browser/OS combinations create a home-screen shortcut rather
than a standalone app window.

The bottom navigation currently has Home, Schedule, Cases, and Profile; Earnings
remains implemented but is temporarily hidden from navigation.
Patients is a separate page with its navigation item temporarily hidden.
Patients and Cases have independent lists and clinic filters. The Patients page supports doctor-scoped name search across its
paginated clinic list. Opening a patient or case replaces its module page with
the detail view and hides the bottom navigation until the detail back button
returns to the list. Patient list cards show the patient name and date; case and
salary-slip cards do not repeat their clinic chip.

After sign-in, Home and Schedule use the same read-only appointment and
follow-up response across ready linked clinics. Each view has clinic chips
without an `All` option, selects the first clinic whenever the view opens, and
shows records for that clinic only without clinic-grouped sections or repeated
clinic badges. If the Worker requires scoped schedule requests, the client
loads each ready clinic by its returned link ID. Patients and Cases are
independent pages and each keeps its clinic-only chips. Earnings shows clinic-only chips and selects the first clinic in the
server-provided alphabetical order whenever the module opens. These modules
query one clinic at a time, and records from different clinic databases are
not merged. Earnings shows the full available payout history without a
pay-period filter. Cases use explicit assignments in
`chief_complaint_case_doctors`; case details include treatment stages and
stable staff-ID completion attribution. Patients are active patients with at
least one case assigned to the linked staff ID. Each patient-detail request
rechecks that relation; case notes and prescriptions are limited to those
assigned cases, follow-ups to the linked requester staff ID, and chart rows to
the scoped patient. Billing data and private imaging bytes/links are not
returned. Earnings reads recorded `salary_payouts` for that staff ID, filters
out voided rows, and never treats patient charges or treatment prices as
doctor earnings.

Home, Schedule, Patients, Cases, and Earnings use five content-shaped shimmer
list skeletons while their data is loading. Case and patient detail views use the
same treatment while their records load. Earnings keeps its history and empty
state without rendering a separate load-error panel.

Every doctor clinic-data request re-resolves the profile, active clinic link,
tenant, database/schema, and active doctor staff row. The browser sends an
opaque returned link ID, but cannot choose a tenant or staff ID. Cases and
Patients lists use bounded pagination. Home, Schedule, Cases, and Patients
retain their error and retry feedback; Earnings clears the history area on a
failed load and retries when the module is reopened. This workspace does not
use clinic User Management or add email verification/OTP. It reuses the clinic
web workspace’s Bikram Sambat date utility. Inter and Poppins fonts load from Google Fonts; the
application does not send clinic or profile data to those font hosts.

`GET /v1/doctor/schedule?linkId=all` resolves each ready clinic link on the
server and returns clinic-grouped schedules; a specific link ID continues to
return a single-clinic schedule. No database migration is required for this
presentation change because clinic ownership is represented by the linked
Clinic D1 database and doctor staff ID.

`GET /v1/doctor/patients` accepts an optional `q` patient-name search in addition
to its clinic link, page size, and cursor. The Worker applies the name match
inside the same active-patient and assigned-doctor scope before paginating.

`GET /v1/doctor/cases` accepts `status=all`, `status=in_progress`, or
`status=completed` and returns clinic-scoped totals alongside the paginated
cases. The completed filter groups database statuses `completed` and `closed`;
each case card still shows its exact status.

`PATCH /v1/doctor/profile` updates the signed-in doctor's name, date of birth,
and experience with a row-version check. The email is immutable. These Profile
changes are local until the Worker PR is merged and deployed to staging; the
Browser Edition/mobile frontend remains local by request.

`main.js`, `doctorModules.js`, `styles.css`, and
`assets/doctor-workspace-hero.png` and `assets/sajilo-dental-welcome-hero.png` are browser assets. Their public paths are
explicitly listed in `apps/clinic-web/browser-edition/tools/static-routes.mjs`
and copied into the local staging and production outputs by their guarded
Browser Edition builders. The app requires a connected Browser Edition flavor
and a Worker with the doctor-profile, Schedule, Cases, Patients, and Earnings
routes. The current
DEN-0029–DEN-0032 batch is being implemented on the existing
`feature/DEN-0028-mobile-schedule` branch. Its changes are local and have not
been pushed or deployed. The new read routes use the existing Clinic D1 schema;
they do not add a database migration.
