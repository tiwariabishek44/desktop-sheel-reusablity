# Growth Roadmap

Growth is gated by operating evidence, not clinic count alone.

## Phase 1 — 2–3 pilot clinics

Use close support, controlled provisioning, documented acceptance, tenant-isolation checks, verified backups, and rapid feedback. Manual steps are acceptable when they are explicit, repeatable, and audited.

## Phase 2 — up to 10 clinics

Remove repeated onboarding work, add reliable monitoring and alerting, formalize support and incident ownership, test restore procedures, and track product adoption and commercial conversion.

## Phase 3 — 10 to 50 clinics

Automate tenant provisioning, schema upgrades, backup verification, health reporting, and operator reconciliation. Reduce clinic-specific code and strengthen regression and authorization testing.

## Phase 4 — 50 to 100 clinics

Use measured load and operating costs to address bottlenecks. Formalize service objectives, support capacity, disaster recovery, privacy controls, and release governance. The current Cloudflare/Firebase architecture remains valid unless evidence shows a specific constraint.

## Phase 5 — toward 500 clinics

Reassess organizational and technical needs. A Spring Boot service may be appropriate when the team needs richer backend workflows, long-running processing, broader integrations, or staffing standardization. It should be an evidence-led service evolution or staged migration, not an automatic full rewrite at clinic 50.

The earlier detailed rollout material is retained as historical planning in
[`docs/history/rollout/`](../history/rollout/). Where
its older clinic targets or status differ, this roadmap and current business
status win.
