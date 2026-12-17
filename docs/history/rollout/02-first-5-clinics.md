# Milestone: First 5 Clinics

## Objective

Onboard five real clinics gradually, learn from daily use, and prove that the
system can operate safely with separate clinic data while the founders retain
close operational control.

This is a controlled live pilot, not an unattended general-availability launch.

## Rollout shape

Do not activate all five clinics on the same day.

Recommended sequence:

```text
Clinic 1
  -> observe and stabilize
Clinic 2
  -> confirm onboarding is repeatable
Clinics 3-4
  -> validate multiple active tenants
Clinic 5
  -> demonstrate readiness for the 10-clinic milestone
```

A fixed waiting period is not required. Progress is based on evidence from the
previous clinic, not an arbitrary number of days.

## Pilot access model

Until backend role permissions are complete:

- provision only trusted owner/administrator users;
- treat every enabled clinic account as having full clinic-administrator power;
- do not create restricted receptionist or junior-staff accounts;
- do not share one login between multiple people;
- maintain a named person responsible for payments and clinical finalization at
  each clinic.

If a clinic requires multiple users with different data privileges, that clinic
must wait for the role-permission milestone or explicitly operate with trusted
administrator access.

## Minimum safeguards before Clinic 1

These are small, high-value controls rather than a demand to finish every future
improvement.

### Account and secret safety

- Remove or rotate real-looking demo credentials stored in tracked local/staging
  configuration.
- Create a unique Firebase account for the clinic owner.
- Set the owner password through the Super Admin tenant form and deliver it through an approved channel.
- Confirm that the owner securely stores the operator-defined password and can sign in.
- Confirm that disabling the clinic user immediately denies API access.

### Data isolation

- Provision a unique Clinic D1 database.
- Verify that the clinic is bound only to its own database.
- Perform a negative test proving that Clinic A cannot read Clinic B data.
- Verify that patient media is stored under the intended tenant-derived R2 key.
- Confirm that browser-supplied tenant identifiers do not change routing.

### Recovery

- Document the exact D1 recovery steps.
- Perform one recovery exercise using synthetic data before real patient data is
  accepted.
- Document how private R2 files are inventoried and recovered.
- Record who is authorized to initiate recovery.

### Release safety

- Record the frontend version, Worker version, and clinic schema version used at
  onboarding.
- Run the complete local verification suite before the release.
- Run an authenticated smoke test after deployment.
- Keep a known rollback or previous-release reference.
- Avoid schema deployment during clinic operating hours.

### Support visibility

- Establish one direct support channel for pilot clinics.
- Capture Worker errors with a request identifier and tenant-safe context.
- Maintain an incident log containing impact, clinic, start time, resolution,
  and follow-up action.
- Define one technical owner who can suspend an affected tenant without
  affecting other clinics.

## Clinic onboarding checklist

For every one of the five clinics:

1. Create and review the tenant record.
2. Provision its Clinic D1 and R2 prefix.
3. Verify the clinic schema version.
4. Verify the clinic profile, branch, timezone, and currency.
5. Create the named administrator account.
6. Complete secure credential handoff.
7. Confirm sign-in and `/v1/me` behavior.
8. Create a synthetic patient and complete the primary workflow.
9. Verify appointment, clinical work, payment, and receipt/report behavior.
10. Upload and retrieve one synthetic private document.
11. Confirm Clinic A cannot access another clinic's data.
12. Record the deployed versions and onboarding result.
13. Train the clinic owner on the known pilot limitations.
14. Begin real usage only after the smoke test is accepted.

## Operational rules during the first-five milestone

### Clinical and payment correctness

Until concurrency hardening is complete:

- avoid having two people finalize the same patient encounter simultaneously;
- use one responsible operator for checkout/payment entry;
- reconcile recent payment and balance records during early usage;
- investigate duplicate-looking ledger facts before editing more records;
- preserve audit history rather than directly changing database rows.

### Data migration

- Prefer a limited verified import over a large unverified historical import.
- Reconcile imported patient counts and key balances.
- Keep an import record identifying source, time, count, and operator.
- Test large datasets before importing them into a clinic used during working
  hours.

### Trial and paid handling

- Trial status is commercial metadata only.
- Do not create a second tenant or clinic database when a clinic becomes paid.
- Conversion to paid updates the platform commercial record and preserves the
  same identity, database, files, and workflows.
- Do not condition clinical feature rendering on payment status.

## Improvements to complete during this milestone

These can be completed progressively while the first clinics are being added:

1. Add backend protection against duplicate clinical-stage finalization.
2. Make patient-payment balance updates safe under concurrent requests.
3. Add uniqueness/safety protection for financial corrections and reversals.
4. Add a global lock around Worker binding regeneration during provisioning.
5. Add essential structured error logging and alerting.
6. Add a repeatable D1 recovery script or operator runbook.
7. Add at least one authenticated browser test for the primary clinic workflow.

## Evidence to collect

Track at least:

- active users per clinic;
- patient and appointment counts;
- API error count and repeated error codes;
- typical and slow API latency;
- support requests by category;
- duplicate or correction events in financial records;
- frontend load time for the clinic workspace;
- provisioning time and failures;
- backup/recovery exercise result;
- clinic-reported workflow blockers.

Avoid collecting patient names or sensitive clinical content in operational
logs and dashboards.

## Exit criteria

The project may move to the 10-clinic milestone when:

- five clinic databases are independently provisioned and verified;
- no known cross-tenant access path exists;
- each clinic has a named administrator and no unapproved shared login;
- the main patient-to-treatment-to-payment workflow is operating;
- concurrency protection is implemented or there is a documented, actively
  enforced temporary single-operator control;
- at least one D1 recovery exercise has succeeded;
- production-impacting failures can be detected and investigated;
- no unresolved critical patient-data or financial-integrity incident remains;
- the onboarding checklist is repeatable without undocumented manual steps.
