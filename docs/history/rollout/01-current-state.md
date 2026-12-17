# Current System State

## Current classification

The Dental SaaS is a production-oriented pre-production system. It is beyond a
throwaway prototype because it has a real backend trust boundary, isolated
tenant databases, provisioning, authentication, clinical workflows, finance
workflows, private media, audit records, migrations, tests, and staging
deployment automation.

It is not yet an unattended, fully mature production platform. The appropriate
next step is a closely supported pilot with a small number of clinics.

## Current architecture

| Layer | Current implementation | Assessment |
|---|---|---|
| Frontend | Static Next.js/React application on Firebase Hosting | Appropriate for the planned scale |
| Identity | Firebase email/password authentication | Appropriate; privileged-account controls can mature later |
| API | Central Cloudflare Worker with a versioned `/v1` boundary | Good migration and security boundary |
| Platform metadata | Control D1 | Correct location for tenants, users, provisioning, trial, and billing metadata |
| Clinic data | Separate D1 database for each clinic | Strong tenant-isolation foundation |
| Documents/media | Private R2 with tenant-derived object keys | Appropriate, with lifecycle and recovery work remaining |
| Provisioning | GitHub Actions plus restricted provisioning script | Usable for supervised onboarding; not yet fully resumable |

## Capabilities already present

The current implementation includes the principal workflows needed for an
initial clinic pilot:

- clinic authentication and session resolution;
- tenant-safe Clinic D1 selection through Control D1;
- clinic profile and branch information;
- patient registration, search, profile, and treatment history;
- appointments, follow-ups, clinical work, and prescriptions;
- patient charges, payments, balances, and financial reporting;
- laboratory orders, suppliers, purchases, and supplier payments;
- expenses and salary payouts;
- staff records and documents;
- treatment protocols and stages;
- private patient media;
- platform tenant provisioning and initial administrator creation;
- schema migrations, audit events, and idempotency support in major commands.

## Verified engineering baseline

At the time of this review, the local verification baseline passed:

- frontend TypeScript checking;
- ESLint with zero warnings;
- Worker TypeScript checking;
- 25 test files and 251 automated tests;
- local static production build;
- staging static production build.

This is useful evidence, but it does not replace browser, multi-tenant,
concurrency, load, and recovery testing.

## Strong current properties

### Tenant isolation

The browser does not provide the authoritative clinic database selector. The
Worker verifies the Firebase identity, resolves the enabled clinic user from
Control D1, confirms that the tenant and database are active, verifies the
expected schema, and selects a server-configured clinic binding.

This is the correct security boundary and is suitable for gradual growth.

### Trial and paid separation

Trial and billing records are platform commercial records. They are not feature
gates for clinic operations. Clinic access currently depends on tenant, user,
database, and schema readiness—not payment status.

That matches the product rule that trial and paid clinics use the same product.

### Per-clinic data partitioning

Each clinic has its own D1 database. This limits the blast radius of query and
application mistakes and spreads clinic workloads across separate databases.
Clinical documents remain private in R2 and are reached through authenticated
API operations.

## Known limitations

### Role permissions are intentionally broad

Roles are stored, but most clinical and financial commands currently provide
the same effective access to `admin`, `doctor`, and `reception` users. This is
acceptable only while pilot accounts are restricted to trusted administrators.

Backend authorization must be completed before ordinary staff are given
accounts that are expected to have restricted access.

### High-value concurrency needs hardening

Some patient clinical-finalization, payment, correction, and reversal paths
read state before their final write batch. Parallel actions can potentially
produce duplicate facts or an inconsistent derived balance.

Early clinics can reduce this risk with a single responsible checkout operator,
but database-level compare-and-set and uniqueness protections are required as
multi-user usage grows.

### Provisioning is supervised rather than self-healing

Provisioning creates the database, applies migrations, deploys the binding,
seeds clinic data, creates the Firebase administrator, and activates the
tenant. It is suitable for a small supervised rollout.

It is not yet safely resumable after every partial failure, and concurrent
tenant provisioning can race the shared Worker binding deployment.

### Frontend data loading is too eager

Some workspace code loads complete or broad datasets even when the user has not
opened the related feature. This is manageable for small pilot datasets but
will become inefficient for clinics with large historical patient lists.

### Operational maturity remains limited

The current system still needs stronger:

- backup and restore procedures;
- request tracing, dashboards, and alerts;
- automated browser and real-D1 integration tests;
- role-based denial tests;
- deployment/migration coordination;
- rate limiting and privileged-account protection;
- data retention, export, consent, and clinic-offboarding procedures.

## Current decision

The current architecture does not need replacement before clinic onboarding.
The system may enter a controlled five-clinic pilot after the minimum safeguards
in `02-first-5-clinics.md` are satisfied.
