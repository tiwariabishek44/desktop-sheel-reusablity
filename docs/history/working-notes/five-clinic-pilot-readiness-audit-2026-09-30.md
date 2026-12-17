# Five-clinic pilot readiness audit

**Date:** 2026-09-30  
**Scope:** Read-only assessment of the Cloudfare-staging Dental SaaS for the
first five full-featured clinic trials. Trial status is treated as commercial
metadata only: each clinic needs the same clinical product and tenant boundary
as a paid clinic.  
**Decision:** **NO-GO for Clinic 1 and therefore NO-GO for five-clinic
onboarding today.** The architecture is suitable, and much of the application
works, but the minimum pilot safeguards have not yet been proven or completed.

## What was examined

- `saas-live-and-inproviemetn/01-current-state.md` and
  `02-first-5-clinics.md` (the active pilot criteria);
- canonical Cloudflare architecture and its Worker, Control D1, R2, finance,
  and recovery contracts;
- current frontend, Worker, Clinic/Control D1 migrations, provisioning tool,
  GitHub workflow definitions, and automated tests;
- deployed staging health, recent deployment records, prior authenticated
  staging acceptance evidence, and the current browser-based realistic-workflow
  exercise.

## Evidence that is positive

| Area | Evidence | Assessment |
| --- | --- | --- |
| Tenant routing | The Worker verifies Firebase identity, reads the server-side `clinic_users` mapping in Control D1, then selects only an allowlisted Clinic D1 binding. The browser does not choose a tenant, D1 binding, or R2 prefix. | Strong design and implementation basis. |
| Data partitioning | Control D1 keeps tenant/access metadata separate from Clinic D1. Each active tenant has one Clinic D1 binding; patient media keys are tenant-derived and Worker-authorised. | Appropriate for a five-clinic pilot. |
| Clinic workflows | Patient care, appointments, clinical work, payments, lab, suppliers, purchases, expenses, salary, staff, protocols, and private-media routes exist behind the Worker boundary. | Broad functional scope is present. |
| Write safety | Material commands use idempotency receipts; many mutable objects use row versions; finance corrections/voids retain linked history. | Good foundation, but live concurrency needs separate proof. |
| Role boundary | Current code gives admin/doctor/reception distinct capabilities; doctors cannot collect payments and reception cannot access Work Entry. | Better than the older rollout document's temporary all-admin restriction. Documentation should be reconciled before training clinics. |
| Local verification | This audit ran `npm run test:local`: frontend typecheck, zero-warning lint, Worker typecheck, and **30 test files / 277 tests** passed. The staging production build also compiled, typechecked, and generated its static pages without an error. | Good local regression evidence. |
| Deployed Worker reachability | `GET /health` on the staging Worker returned `200` with `status: ok`. The latest Worker deployment for `d4af73f` succeeded on 2026-09-30. | Basic service availability is confirmed. |

## Launch blockers

### B-01 — Recovery is designed but not implemented or proven

The first-five-clinic plan requires a successful D1/R2 recovery exercise before
Clinic 1 accepts real patient data. The recovery architecture specifies daily
backups, tenant manifests, restore operations, and monthly restore tests.

The current implementation contains no backup/restore service, tool, or
workflow. Repository search found the recovery material only in architecture
documents, not in executable platform operations. There is therefore no
verified D1 recovery procedure, R2 recovery procedure, recovery owner, or
restore evidence.

**Required before Clinic 1:** implement and run a synthetic one-tenant backup
and restore exercise; record the manifest, record/file-count checks, recovery
time, operator, and result.

### B-02 — Five-tenant provisioning is not current evidence, and shared binding deployment can race

Provisioning is a useful supervised flow: it creates Clinic D1, applies the
schema, deploys a generated Worker binding, seeds the branch/protocol pack,
links Firebase identity, and activates the tenant.

However, every provisioning run redeploys the **central Worker binding list**.
The GitHub workflow serialises only the same tenant ID (`tenant-provision-<id>`)
and does not have a global lock for that shared binding deployment. Two clinic
provisioning operations can therefore race and overwrite a binding manifest.

There is one successful staging provisioning E2E run, but it ran on 2026-09-25
at commit `056cf96`, not on the current deployed Worker/frontend revisions.
There is no current evidence of two live isolated tenants, much less five,
being provisioned and verified.

**Required before Clinic 1/2:** add a global binding-deployment lock or an
equivalent queued provisioner, then perform a fresh disposable two-tenant E2E
run. The actual pilot must be sequential: Clinic 1, observe; Clinic 2, confirm
repeatability; then Clinics 3–5.

### B-03 — Hosted Finance UI is not release-ready for real clinic money

Current browser testing created and verified purchase, supplier-payment,
expense, lab-invoice, and salary facts. The Purchase and Supplier Payment
screens saved the expected records, but Finance → Transaction Record displayed
`Purchases Rs 0` and `Lab Purchases Rs 0` even though the invoices were present
in Purchases. The prior browser report also observed supplier summary cards at
zero despite a valid supplier balance.

The code-level root cause was diagnosed and fixed in source at `36669c8`; the
latest Worker deployment includes it. But frontend deployment is deliberately
manual and the latest Firebase Hosting deployment is still `e0ead5e` from
2026-09-29, while the current remote branch is `ae204bd`. Staging is therefore
serving an older frontend against a newer Worker.

**Required before Clinic 1:** deploy the reviewed frontend version, repeat the
purchase/payment/lab reconciliation in the hosted UI, and add regression checks
for every Finance overview metric. Do not accept real clinic finance records
while the overview can misstate invoice volume or supplier liability.

### B-04 — Current browser clinical workflow has unresolved failures

During the current realistic staging data-entry exercise:

- the New Patient wizard accepted Nisha Tamang's fictional demographics but
  failed to render the transition beyond step 1, so no new active case,
  prescription, or chart could be created;
- the lab supplier-payment form repeatedly hung at **Record payment** after
  valid entry, so that payment is not counted as persisted;
- browser-only X-ray upload could not be completed because the available
  controlled browser surface exposes the file input but no file-selection
  method.

The first two need immediate independent manual reproduction in the deployed
frontend, because the controlled browser also experienced intermittent tab
instability. They cannot be dismissed as automation-only defects until that
reproduction is complete. The third is a test-tool limitation, not proof that
the product upload route fails; it still leaves the hosted UI upload flow
unverified for this pilot.

**Required before Clinic 1:** independently reproduce/fix/clear the wizard and
lab-payment findings, then run one full browser workflow through patient
intake, active treatment, payment, prescription, lab, and one private X-ray.

### B-05 — Recovery, support, and monitoring operating evidence is absent

The rollout gate requires a support channel, named technical owner able to
suspend one tenant, incident log, Worker error context/request IDs, and
operational alerts. The Worker exposes health and request-timing mechanisms,
but this audit found no deployed alerting/dashboard/incident-runbook evidence.

**Required before Clinic 1:** name the on-call technical owner and support
channel, create the incident log, verify tenant suspension using a disposable
tenant, and document how a correlation ID reaches the responsible operator.

## Important unproven gates

These are not claimed as passing:

1. A known-record cross-tenant denial using two real disposable tenant
   accounts. Current tests prove actor-bound routing and unknown-ID scoped
   denial, but that is not an actual two-tenant access test.
2. A current end-to-end provisioning run against the current Worker and hosted
   frontend.
3. A D1 and R2 backup/restore exercise.
4. Concurrent payment/finalisation stress. Idempotency and version tests pass,
   but real parallel writes have not been tested under a controlled load.
5. A full manual browser sign-in/logout and file upload lifecycle on the current
   hosted frontend.
6. Secure operational credential-handoff evidence and confirmation that
   tracked staging/local configuration contains no demo-looking credentials.

## Deployment coherence finding

The Worker deploys automatically on `cloudfare-staging` Worker changes, but
the frontend deploy is manual. That can leave an incompatible or stale hosted
UI after a backend update, as seen here. This is a release-process risk for a
clinical product.

Before pilot launch, every release should record one package of evidence:

```text
frontend commit + Worker commit + Clinic schema version
  -> local suite
  -> controlled migration (if required)
  -> Worker deployment
  -> frontend deployment
  -> authenticated smoke and Finance reconciliation
  -> onboarding record
```

## Recommended pilot decision

Do **not** onboard a real clinic yet. The right next milestone is a short
**Clinic-1 launch gate**, not broad five-clinic activation:

1. clear B-01 through B-05;
2. provision one new disposable tenant using the current release;
3. prove cross-tenant denial against the existing staging tenant;
4. perform the complete browser workflow with synthetic data;
5. restore that disposable tenant from backup;
6. record the exact deployed versions, named owner, support route, and results;
7. only then onboard Clinic 1 and observe it closely before provisioning
   Clinic 2.

The architecture does not need replacing. The launch must wait for evidence
that the operational controls and currently hosted user journeys match the
architecture.
