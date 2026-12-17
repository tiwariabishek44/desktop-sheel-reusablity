# Milestone: Gradual Growth from 10 to Approximately 50 Clinics

## Objective

Grow from ten clinics toward approximately fifty without replacing a viable
architecture prematurely. Improvements are driven by observed clinic volume,
data size, reliability, security, and support needs—not the clinic number alone.

## Capacity position

The current Cloudflare/Firebase structure is capable of this stage:

- fifty Clinic D1 databases are far below the platform database limit;
- approximately fifty-one D1 bindings, including Control D1, are far below the
  per-Worker binding limit;
- each clinic receives a separate database execution/storage boundary;
- large media stays in R2 rather than consuming Clinic D1 storage;
- Firebase Authentication and static Firebase Hosting are suitable for this
  user count;
- the central Worker remains one stable API boundary for the frontend.

Clinic count is not the only capacity measure. Continue tracking concurrent
users, patient records, appointments, API requests, reporting workload, and R2
storage per clinic.

## Phase A: 10 to 25 clinics

### Reliability and release management

- Use one pilot/canary tenant before broad backend releases.
- Automate ordered Clinic D1 schema upgrades and verification.
- Prevent incompatible Worker code from reaching clinics on an older schema.
- Define automatic deployment failure and rollback signals.
- Maintain a release history linking code and schema versions.

### Performance

- Establish p50, p95, and p99 API-latency baselines.
- Load-test the Worker across multiple clinic databases.
- Test one large clinic separately because per-clinic size can matter more than
  total clinic count.
- Add indexes based on measured query plans and real query patterns.
- Paginate every collection whose growth is not naturally bounded.
- Move expensive reports to bounded queries or precomputed summaries where
  evidence shows a need.

### Operations

- Schedule automated clinic database exports or the chosen long-retention
  backup mechanism.
- Perform periodic restore exercises.
- Establish on-call ownership and incident severity definitions.
- Track availability, latency, error rate, and failed provisioning.
- Add scheduled cleanup for expired sessions, handoffs, upload intents, and
  abandoned R2 objects where applicable.

### Data governance

- Define clinic offboarding and export procedures.
- Define patient-data retention, correction, and deletion/anonymization rules
  for the operating jurisdiction.
- Add consent/withdrawal handling where required by the product and law.
- Limit sensitive information in logs, analytics, and support screenshots.
- Document data residency and third-party service responsibilities.

## Phase B: 25 to approximately 50 clinics

### Platform automation

- Make tenant provisioning, validation, suspension, recovery, and offboarding
  standard platform operations.
- Provide an operator dashboard for tenant/schema/backup health.
- Detect configuration drift between Control D1 and deployed Worker bindings.
- Ensure concurrent provisioning cannot overwrite another tenant's binding.
- Automate post-provision and post-deploy acceptance checks.

### Security maturity

- Require MFA for privileged platform and clinic accounts.
- Review the complete role/permission matrix periodically.
- Add security-event monitoring and suspicious-access alerts.
- Perform an external penetration/security review.
- Rotate secrets and service credentials on a defined schedule.
- Review dependency and supply-chain findings as part of every release cycle.

### Support maturity

- Define response targets for clinic-impacting incidents.
- Maintain a searchable support knowledge base.
- Track issue frequency and affected clinics.
- Separate product defects, training needs, data corrections, and feature
  requests.
- Ensure support staff cannot gain unnecessary clinical-data access.

### Business continuity

- Establish documented recovery-time and recovery-point objectives.
- Verify that a single clinic can be recovered without affecting others.
- Exercise Control D1 recovery because it is shared platform metadata.
- Test frontend and API rollback independently.
- Maintain an incident communication process for affected clinics.

## Architecture checkpoints

Re-evaluate the architecture based on evidence at approximately 10, 25, and 50
clinics. Ask:

- Is any Clinic D1 approaching its storage or sustained concurrency limits?
- Are Worker CPU, latency, or outgoing-service calls causing material issues?
- Is Control D1 becoming a bottleneck?
- Are cross-clinic reporting requirements increasing?
- Are background jobs becoming long-running or difficult to coordinate?
- Are regulatory or customer contracts requiring different infrastructure?
- Does the engineering team have a demonstrated operational advantage in
  another backend platform?

If the answers remain negative, continuing with Cloudflare/Firebase is a valid
production choice.

## Spring Boot decision rule

Do not migrate solely because the system reaches 50 clinics. Spring Boot should
be considered only when it solves a demonstrated requirement such as:

- complex multi-row transactional workloads that are difficult to express
  safely in D1;
- a PostgreSQL-centered analytics or integration platform;
- long-running background processing;
- private-network or dedicated-environment requirements;
- regulatory/customer hosting requirements;
- a larger Java team with clear operational advantages;
- measured Cloudflare constraints that cannot be resolved economically.

## Preparing for a possible migration without committing to one

- Define the `/v1` API in OpenAPI or an equivalent versioned contract.
- Generate shared frontend/backend schemas where practical.
- Keep domain rules out of the Worker route dispatcher.
- Keep D1 queries behind repository boundaries.
- Document money units, timestamps, identifiers, and audit invariants.
- Maintain per-clinic export and reconciliation tooling.
- Keep Firebase Authentication initially if a backend migration occurs, so
  identity and data migration are not forced into the same release.

A future migration should proceed clinic by clinic behind the stable API, with
reconciliation and a rollback path. Uncontrolled dual-write should be avoided.

## Success criteria at approximately 50 clinics

The system is operating as a mature production platform when:

- clinic onboarding is repeatable and mostly automated;
- every clinic remains isolated and schema-compatible;
- role permissions are enforced and tested;
- financial and clinical commands are concurrency-safe;
- performance remains within defined objectives under realistic load;
- backups run and restores are exercised;
- deployments are staged, observed, and reversible;
- incidents are detected before most clinics report them;
- clinic export, suspension, and offboarding are documented and tested;
- security, privacy, and data-governance responsibilities are owned;
- the team can operate the platform without relying on undocumented founder
  knowledge.

## Long-term conclusion

The path to fifty clinics is an operational and engineering-maturity program,
not an automatic backend rewrite. The current architecture can remain in place
through this growth if each milestone closes the risks exposed by the previous
one.
