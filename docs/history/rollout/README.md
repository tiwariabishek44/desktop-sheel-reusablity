# Dental SaaS Live Rollout and Improvement Plan

> Historical planning baseline. Current business status and growth direction
> are maintained in `docs/business/BUSINESS_STATUS.md` and
> `docs/business/GROWTH_ROADMAP.md`.

## Purpose

This folder defines how the Dental SaaS moves from its current staging state to
real clinic usage without pretending that all production maturity must exist on
day one.

The rollout is intentionally gradual:

```text
current staging system
        -> first 5 controlled clinics
        -> 10 total clinics
        -> gradual growth through 25 clinics
        -> approximately 50 clinics
```

The documents separate immediate onboarding needs from improvements that can be
made while real clinics are using the product.

## Commercial-status rule

Trial and paid clinics use the same clinical product, database, API, and feature
set. Trial is a customer-acquisition and commercial status only.

- Trial expiration must not silently remove clinical features.
- Converting a clinic to paid must not move or recreate its clinical data.
- The clinical workspace must not branch into separate trial and paid versions.
- Any future access suspension must be an explicit platform/business decision,
  not an accidental side effect of a trial date or billing record.

## Architecture direction

The current architecture remains the planned architecture for this rollout:

```text
Firebase Hosting + static Next.js frontend
                    |
Firebase Authentication
                    |
central Cloudflare Worker API
                    |
        +-----------+------------+
        |                        |
Control D1                one Clinic D1 per tenant
tenant/access metadata    clinic-owned operational data
                                 |
                         private tenant-prefixed R2 media
```

The architecture is capable of supporting approximately 50 clinics. The main
work is progressive correctness, security, automation, and operational
maturity—not replacing the platform solely because the clinic count grows.

## Documents

1. [01-current-state.md](./01-current-state.md) — what exists now, what is
   strong, and what remains intentionally incomplete.
2. [02-first-5-clinics.md](./02-first-5-clinics.md) — controlled pilot plan and
   minimum safeguards for the first five clinics.
3. [03-up-to-10-clinics.md](./03-up-to-10-clinics.md) — hardening required while
   expanding from five to ten total clinics.
4. [04-gradual-growth-to-50.md](./04-gradual-growth-to-50.md) — staged operating
   and engineering improvements for growth through 25 and approximately 50
   clinics.

## How to use these documents

- Treat each milestone's exit criteria as the gate for entering the next stage.
- Update the current-state document when important implementation facts change.
- Record evidence such as test runs, restore exercises, incidents, and rollout
  outcomes instead of marking work complete only because code exists.
- Do not delay a controlled pilot for improvements explicitly assigned to a
  later milestone unless new evidence shows that they create immediate patient,
  financial, security, or data-loss risk.

## Document status

This plan describes the `cloudfare-staging` working tree reviewed on
2026-09-29. It is a living rollout plan and must stay aligned with the deployed
staging implementation.
