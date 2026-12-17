# Global Doctor Profile and Clinic Staff Linking

**Status:** DEN-0027 profile/linking and DEN-0028 Schedule are deployed to Cloudflare staging. DEN-0029–DEN-0032 (Cases, Patients, Earnings, and Home) are being implemented locally in `/tmp/dental-saas-feature-DEN-0028` on `feature/DEN-0028-mobile-schedule`; the batch is not pushed or deployed.
**Scope:** A doctor-owned account, its association with clinic-local doctor staff records, and read-only mobile data access through the active linked doctor staff record.

## Product decisions

The system has three distinct records and access paths:

| Concept | Owner | V1 purpose |
| --- | --- | --- |
| Doctor profile and login | Doctor | The doctor creates and signs into a personal profile using their own email and password. |
| Doctor staff record | Clinic | The clinic records the doctor as a member of its staff and may link that record to an existing doctor profile. |
| Clinic workspace login | Clinic | The clinic creates and manages its own accounts and permissions through User Management. |

A doctor profile is not a clinic workspace login. A clinic staff record is not a login account. Linking them does not create a clinic user or grant clinic workspace capabilities.

The existing clinic account flow uses clinic login names such as username@sphirontech.com. A doctor profile uses the doctor's personal email, for example a Gmail address. Those different addresses can be separate Firebase accounts in the same Firebase project.

## V1 scope

### Doctor profile creation and sign-in

- The doctor registers with email, full name, date of birth, experience, and password.
- Email verification is not required during V1 registration. The account can be used after successful registration and Firebase account creation.
- V1 treats experience as a whole number of years, stored as experience_years. This is an implementation assumption to confirm if the product means a different form of experience.
- Firebase Authentication manages sign-in credentials and passwords. The application must never store the password in D1.
- Control D1 stores the profile and its Firebase UID. The UID, rather than email, is the stable identity key after account creation.
- The doctor can register, sign in, read their own profile, and update the profile name, date of birth, and experience. The email remains immutable because it is the Firebase sign-in identity used for clinic profile matching. Profile updates use a row-version check. The mobile UI displays and selects dates in Bikram Sambat; Control D1 stores Gregorian ISO dates. DEN-0028 adds read-only Schedule access. DEN-0029–DEN-0032 extend the mobile app with assigned Cases, patients linked through assigned cases, recorded salary payouts, and a Home preview sourced from the same Schedule response.

### Clinic staff association

- The clinic admin continues to create the clinic-local staff record in the Staff module.
- For doctor staff records, the email typed in the Staff form is a transient lookup value. It is not saved unless it matches an existing doctor profile.
- The Worker normalizes the email by trimming whitespace and lowercasing it, then checks for an exact profile-email match. No email ownership verification or invitation is required in V1.
- The Staff form shows a limited profile preview when a match exists. The preview should include the doctor's name and may include experience years. It must not expose the doctor's date of birth, password, or Firebase UID.
- On staff save, the Worker repeats the match and creates the association immediately when a profile exists. The browser's preview result is not trusted as proof of a match.
- If no profile matches, the clinic staff record is still saved without a global profile link and with its email field empty (`NULL`). The unmatched lookup email is not retained in the staff row, command receipt, or audit metadata. An admin can enter a matching profile email on a later edit.
- If a profile matches, the Worker persists the normalized email from the matched profile on the staff row and creates the link. It does not persist the raw browser input as the authority for that email.
- Linking applies only to staff records whose staff type is doctor. Other staff types keep their existing behavior.
- If the email changes to one with no matching profile, the old association is revoked so the staff record does not remain linked to the wrong doctor.
- No invitation or doctor-acceptance flow is part of V1.

### Explicit exclusions

- No changes to clinic User Management or clinic workspace login creation.
- No doctor write access to clinic data. The mobile Worker routes are read-only and recheck the authenticated profile, active doctor-clinic link, tenant/schema, and active doctor staff row. Case access uses assigned stable staff IDs; patient access requires an active patient with an explicitly assigned case. Billing is excluded, and private imaging bytes or object links are not returned.
- No email-verification flow at profile creation.
- No invitation or doctor-acceptance flow.
- This architecture decision does not itself authorize Cloudflare changes. DEN-0027 separately authorizes the additive Control D1 migration and Worker deployment to staging only; frontend hosting and production remain out of scope.

### Multi-clinic mobile presentation

The doctor can have active links to multiple clinic Staff records. Mobile Home
and Schedule default to `All`, with an additional chip for each ready clinic;
the Worker returns schedules grouped by clinic and retains each clinic's
timezone and local date boundary. Cases, Patients, and Earnings expose only
clinic chips and default to the first clinic in the server's alphabetical
clinic order whenever the module opens. A clinic selection is view state only
and is not remembered between module visits or sign-ins. Patient IDs and other
records remain scoped to their originating Clinic D1 and are never merged
across tenants. This schedule aggregation uses existing Control D1 links and
Clinic D1 records, so it does not require a new database migration.

The read-only doctor Cases list accepts `status=all`, `status=in_progress`, or
`status=completed`. `in_progress` maps to the clinic case status `open`; the
completed filter groups the clinic statuses `completed` and `closed` while
case records retain their exact status. The response includes staff-scoped
totals for all, in-progress, and completed cases so filters remain accurate
across pagination.

## V1 data model

The profile and association records belong in Control D1, which already stores platform and tenant access metadata. Clinic staff records remain in each clinic's own D1 database.

### Control D1: doctor_profiles

Implemented fields:

| Field | Purpose |
| --- | --- |
| doctor_profile_id | Stable primary key for the doctor profile. |
| firebase_uid | Firebase identity identifier; required and unique. |
| email_normalized | Lowercase, trimmed profile email used for sign-in association and matching; required and unique. |
| full_name | Doctor-provided name; required. |
| date_of_birth | Doctor-provided date in ISO YYYY-MM-DD form; required. |
| experience_years | Non-negative whole number of years of experience; required for the V1 assumption above. |
| status | Profile state, initially active; a disabled profile cannot use the doctor-profile API. |
| created_at, updated_at | Record timestamps. |
| row_version | Positive integer version, initialized to 1. |

There is no password field and no email_verified field in the V1 model. Firebase is the credential store; V1 does not verify email ownership.

### Control D1: doctor_clinic_staff_links

Implemented fields:

| Field | Purpose |
| --- | --- |
| link_id | Stable primary key for the association. |
| doctor_profile_id | Reference to doctor_profiles. |
| tenant_id | Reference to the clinic tenant in Control D1. |
| staff_id | ID of the clinic-local staff_profiles row. |
| status | Active or revoked association state. |
| linked_by_clinic_user_id | Clinic user who made the association. |
| linked_at, updated_at, revoked_at | Association lifecycle timestamps. |

Enforce at most one active doctor profile link for a given tenant_id and staff_id. The clinic staff row is stored in another D1 database, so staff_id cannot have a cross-database foreign key. The Worker must confirm that the row exists in the selected tenant database and has staff_type doctor before linking.

The association uses doctor_profile_id and the tenant/staff identifiers after initial email matching. Email is a matching handle, not the lasting relationship key. Link and unlink events should be recorded in Control D1 platform_audit_events with the clinic tenant and acting clinic user.

This approach leaves Clinic D1 staff_profiles unchanged; its existing optional email field stores only the normalized email of a matched doctor profile for doctor staff records, otherwise it remains NULL. It avoids adding a global-profile column to every clinic database. A future data-access feature may choose to add a local reference or a read model, but that is not part of V1.

## Worker and request flow

### Doctor profile

1. The client creates the Firebase account using the doctor's email and password.
2. The client sends the resulting Firebase ID token and profile fields to the Worker.
3. The Worker verifies the token for the configured Firebase project, uses its Firebase UID and email, validates the profile fields, and creates the Control D1 profile.
4. Doctor-profile requests resolve the Firebase UID through doctor_profiles using a doctor-specific actor resolver. They do not use clinic resolveClinicActor and do not create clinic_users rows.

The Worker takes the normalized email from the authenticated Firebase identity token rather than accepting an email from the request body. This ensures consistency with the signed-in Firebase account; it is not email ownership verification.

### Clinic Staff

1. The Staff UI requests a profile preview after an admin enters an email for a doctor staff record.
2. The clinic staff lookup endpoint requires the existing staff.manage capability and returns only a minimal matching profile preview.
3. The existing staff create/update request saves the clinic-local staff row. The Worker then repeats the Control D1 match and creates, updates, or revokes the association as appropriate.
4. No match is a valid outcome: the staff row saves and remains unlinked.
5. The Worker never accepts a doctor_profile_id from the browser as sufficient authority to create a link.

The preview and save operations are limited to the clinic admin capability already used by Staff. Doctor profile lookup does not change clinic user roles or capabilities.

## Database consistency and audit

Clinic staff data and the central association live in separate D1 databases, so they cannot be committed in one cross-database transaction. The implementation must preserve the staff save if the association write fails, return a clear unlinked/retryable state, and safely retry the association using the existing idempotent staff command behavior. It must not silently claim a link succeeded when Control D1 did not record it.

Changing the staff email must not leave an association to the previous doctor. Revoking one clinic link must not disable or delete the doctor's profile or affect links to other clinics. A future doctor-data endpoint must check the active association and clinic staff status before reading any clinic data; V1 provides no such endpoint.

## V1 implementation status

The current Worker verifies Firebase ID tokens and resolves a Firebase UID to a clinic_users row and one tenant. Clinic User Management creates clinic-scoped login accounts. The Control D1 clinic_users table has a globally unique username and Firebase UID. User Management currently constructs clinic login addresses using the sphirontech.com domain.

Control D1 now has `doctor_profiles` and `doctor_clinic_staff_links` from migration `0015_doctor_profiles_and_clinic_staff_links.sql`. The doctor Worker API verifies the Firebase ID token and account state, resolves Firebase UID through the doctor profile table, and provides profile registration, self-profile reads, and row-version-protected updates to name, date of birth, and experience. The profile email remains immutable. Passwords remain in Firebase Authentication; email verification is not required.

The Staff GET preview and create/update handlers require `staff.manage`. The preview returns only the matching profile's ID, name, normalized email, and experience. On create/update, the Worker rechecks the match and stores only the matched normalized email; unmatched doctor lookup input is converted to `NULL`. It confirms the tenant-local staff row exists and is a doctor before creating, replacing, or revoking the central link. Link changes are written with an audit event and can be retried after a clinic-row save.

The `apps/mobile-view` login and registration forms use the staging Firebase project and doctor-profile Worker endpoint. Registration shows a blocking progress modal, then signs out and returns to Sign In with the created email prefilled. Firebase local persistence restores the doctor session across browser reopenings, and the mobile workspace provides an explicit Sign out action. DEN-0028's Schedule API, Clinic D1 migration `0019_mobile_doctor_schedule_staff_ids.sql`, Worker release, and Browser Edition release are deployed to Cloudflare staging. The current DEN-0029–DEN-0032 batch adds Cases, Patients, Earnings, and Home read integrations in the existing feature worktree; it is local only. These routes reuse the existing clinic schema and do not add a migration. The Browser Edition Staff create/edit flows show a limited profile preview for matching doctor emails.

The additive Control D1 migration has been applied to Cloudflare staging, and the Worker is deployed there with the complete live staging binding manifest (Control D1, both active Clinic D1 databases, and all configured R2 buckets). The staging health endpoint returns `200 / ok`; unauthenticated doctor-profile and clinic staff-preview requests return their expected authentication errors. The user confirmed doctor registration and sign-in. Clinic User Management and its login records are unchanged. The Browser Edition staging release is deployed; `http://localhost:3003/` is the separate local staging-flavour preview. Production resources were not changed. The current DEN-0029–DEN-0032 doctor-authenticated runtime acceptance remains pending because this batch has not been pushed or deployed.

Relevant sources:

- [Authentication and Authorization](authentication-and-authorization.md)
- [Backend Architecture](backend-architecture.md)
- Control D1 schema: apps/platform-worker/migrations/control/0001_control_d1.sql
- Clinic D1 staff schema: apps/platform-worker/migrations/clinic/0001_clinic_schema.sql
- Clinic staff handlers: apps/platform-worker/src/clinic/staff/staff.controller.ts
- Clinic staff service: apps/platform-worker/src/clinic/staff/staff.service.ts
- Clinic identity resolver: apps/platform-worker/src/clinic/auth/clinicAuth.service.ts
- Clinic account management: apps/platform-worker/src/clinic/clinic-settings/accountManagement.service.ts

## Deferred work

The following remain outside DEN-0027 and DEN-0028 and the current read-only mobile batch:

- Changing clinic-linked appointments, follow-ups, cases, patients, treatment, or salary payouts through the doctor profile.
- Accessing data outside the doctor’s active linked staff record, assigned cases, and the read-only salary payout projection.
- Patient billing access or private image delivery through the doctor mobile API.
- Email ownership verification, invitations, or doctor acceptance. These may be considered later if the product needs stronger account-ownership proof or clinic-data access.
- Detailed profile recovery, email-change recovery, or verified account transfer.
- Any change to clinic User Management or clinic workspace roles.

The implementation scope and acceptance criteria are tracked in [DEN-0027 — Implement V1 doctor profiles and Staff linking](../../tickets/in-progress/DEN-0027-implement-v1-doctor-profiles-and-staff-linking.md).
