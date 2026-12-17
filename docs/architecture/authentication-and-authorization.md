# Authentication and Authorization

## Identity paths

Firebase Authentication proves identity. The Worker establishes application authority.

Clinic path:

1. Browser signs in through Firebase Auth.
2. Browser sends a Firebase ID token to the Worker.
3. Worker verifies the token for the configured Firebase project.
4. Worker resolves the Firebase UID through Control D1 to an enabled clinic user and tenant.
5. Worker returns the clinic session and capabilities from `GET /v1/me`.

Platform path:

1. Super Admin signs in through Firebase Auth.
2. Worker verifies the token.
3. Worker requires a matching enabled `platform_administrators` record in Control D1.
4. Only then may `/v1/platform/*` operations proceed. `GET /v1/platform/session`
   returns the verified Firebase UID, platform-admin display name, and the
   `platform_admin` role for a safe session summary; it does not accept a role
   from the client.

These paths are deliberately separate. A clinic administrator is not automatically a platform administrator.

## V1 doctor-profile identity

V1 adds a doctor-owned profile and login that is separate from a clinic-scoped
clinic_user login. The doctor registers with a personal email, name, date of
birth, experience, and password. Email verification is not required at
registration; Firebase Authentication manages the credential, and Control D1
stores the profile against its Firebase UID.

The doctor may update the profile name, date of birth, and experience through
`PATCH /v1/doctor/profile`. The operation verifies the doctor identity and
requires the current row version; it does not accept an email change. The
mobile profile UI uses Bikram Sambat for date entry and sends the equivalent
Gregorian ISO date to Control D1.

A clinic admin may enter that personal email on a doctor staff record. If it
matches a profile, the Worker links the profile to the clinic-local staff row
when the staff record is saved. If there is no match, the staff record still
saves unlinked. V1 has no invitation or doctor-acceptance step.

Doctor-profile requests use a doctor-specific Worker resolver. They do not
resolve through the clinic_user record or grant clinic workspace roles. DEN-0028
provides read-only Schedule access; the DEN-0029–DEN-0032 implementation adds
read-only Cases, Patients, Earnings, and Home data on the same feature branch.
Every clinic-data request resolves the active profile, active Control D1 link,
active tenant, verified Clinic D1 binding/schema, and active doctor staff row.
The client selects from returned opaque link IDs; it cannot choose a tenant or
staff ID. Appointment reads use `appointments.doctor_staff_id`; follow-up reads
use `follow_ups.requested_by_staff_id`; Cases and case-related patient access
use `chief_complaint_case_doctors.staff_id`; Earnings reads only recorded
`salary_payouts` for that staff ID. Clinic User Management and its clinic-scoped
login flow remain unchanged. DEN-0028 is deployed to staging. The DEN-0029–
DEN-0032 batch is local, unpushed, and not deployed. See
[Global Doctor Profile and Clinic Staff Linking](global-doctor-profile-and-clinic-access.md)
for the schema, API behavior, matching rules, and rollout state.

## Clinic roles

The first-version roles are `admin`, `doctor`, and `reception`. Backend capabilities are defined in `apps/platform-worker/src/clinic/auth/clinicAccess.ts`; the frontend mirrors capability names for navigation and presentation.

The Worker is authoritative. If frontend and backend capabilities differ, correct the drift and keep the Worker restrictive.

The stored account role remains on the tenant-scoped clinic user. During a
verified Firebase login session, the user may choose an allowed workspace role;
Control D1 stores that selection by Firebase UID and token `auth_time`. Every
Worker request resolves the saved role and derives capabilities from it. Admin
accounts may use Admin, Doctor, or Reception workspaces. Doctor and Reception
accounts may use either Doctor or Reception, but never Admin.

For V1, an Admin can leave the Admin workspace without PIN setup and must enter
the fixed four-digit PIN `9876` to return. Five invalid attempts lock PIN
verification for fifteen minutes. The PIN check is performed by the Worker;
the account role still determines whether Admin is an allowed workspace, so a
Doctor or Reception account cannot enter Admin by supplying the PIN. Role
changes are audited, and editing or disabling a Doctor/Reception account clears
its saved workspace-role sessions. Admin-created PIN configuration is deferred
to V2.

`GET /v1/me` reports `accountRole`, active `role`, and allowed
`workspaceRoles`. Clients use `PUT /v1/clinic/workspace-role` to switch; the
fixed PIN is included only when returning to Admin. The old
`PUT /v1/clinic/workspace-pin` setup endpoint is no longer available.

## Credential boundaries

- Browser-safe Firebase web configuration is environment configuration, not backend authority.
- Firebase Admin service accounts, Cloudflare API tokens, provisioning tokens, backup tokens, and bootstrap encryption keys are protected server/workflow secrets.
- The operator-supplied first clinic-admin password is encrypted immediately, consumed only by the restricted provisioner, deleted after Firebase identity creation, and never returned, committed, or logged.
- Do not put bearer tokens or credentials in query strings, URL route state, analytics, screenshots, or documentation.

## Denial model

Use consistent safe errors: missing/invalid authentication is distinct from authenticated access denial, unavailable tenant/schema state, validation failure, conflict, and not-found. Never expose raw SQL, binding names, token claims, or secret material in an API error.

## Sources

- `apps/platform-worker/src/clinic/auth/`
- `apps/platform-worker/src/platform/auth/platformAuth.ts`
- `apps/clinic-web/src/shared/auth/firebaseClient.ts`
- `docs/system/detailed-architecture/02-worker-api-and-authorisation-architecture.md`
- `docs/system/detailed-architecture/11-clinic-role-access-management.md`
