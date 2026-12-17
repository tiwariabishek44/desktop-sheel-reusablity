# DentMitra Dental SaaS Documentation

This repository owns the clinic web application, the trusted Cloudflare Worker,
and the platform architecture and operations it requires. Code, migrations,
and committed configuration remain the executable source of truth.

## Read by task

| Task | Start here |
| --- | --- |
| Frontend change | `codebase/directory-map.md` and `architecture/frontend-architecture.md` |
| Backend, API, database, or tenancy | `architecture/backend-architecture.md` and `system/` |
| Authentication or permissions | `architecture/authentication-and-authorization.md` |
| Clinic feature | `product/feature-map.md` and the relevant workflow |
| UI or navigation | `ui/` |
| System-wide performance and testing findings | `system-testing/` |
| Release, recovery, or onboarding | `operations/` |
| Business direction | `business/` |
| Active plan or completed evidence | `plans/` or `history/` |

## Directory guide

- `architecture/` — frontend, backend, authentication, and tenancy boundaries.
- `codebase/` — placement rules and engineering conventions.
- `product/` — clinic features, roles, and workflows.
- `ui/` — design, navigation, and responsive interaction guidance.
- `system-testing/` — dated system-wide test findings and performance reports.
- `system/` — platform architecture, data-model, and source-of-truth rules.
- `operations/` — onboarding, deployment, recovery, security, and runbooks.
- `business/` — current position, vision, growth, and sales direction.
- `decisions/` — durable architecture decision records.
- `plans/` — active and completed current-era plans.
- `history/` — dated reports and superseded plans; evidence, not current rules.

## Tickets

Use `../tickets/` for Dental SaaS (`DEN-*`), shared-system (`SYS-*`), and
operations (`OPS-*`) work. Follow `../tickets/README.md` before implementing a
meaningful change.

## Maintenance rules

- Update the smallest document that owns a stable fact.
- Keep volatile status in `CURRENT_STATUS.md`.
- Link to source rather than duplicating long route, schema, or configuration listings.
- Never record secrets or patient data.

Last structural review: 2026-10-11.
