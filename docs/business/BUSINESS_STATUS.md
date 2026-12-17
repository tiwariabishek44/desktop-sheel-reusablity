# Business Status

Status date: 2026-10-11.

## Current position

- The immediate operating goal is to onboard 2–3 clinics in a controlled pilot.
- The next product goal is a reliable path toward 100 clinics, improving the system as real usage exposes priorities.
- The longer-term ambition is approximately 500 clinics.
- Dental SaaS and Super Admin are the only active application projects in this workspace.
- Both local repositories are currently on their `production` branches and matched their configured `origin/production` when this documentation was reorganized.

This file does not claim that the latest source is deployed or accepted in production. Deployment and live resource state must be checked directly before relying on them.

## Business model boundary

Trial and paid clinics use the same clinical product and tenant data. Trial, plan, billing, lead, and website/domain status are commercial concerns managed through the platform control plane; they must not create a second clinical product or silently move clinic data.

## Immediate priorities

1. Complete safe onboarding and support for the first 2–3 clinics.
2. Prove backup and restore, tenant isolation, monitoring, and incident handling.
3. Turn clinic provisioning and upgrades into repeatable operator procedures.
4. Capture clinic feedback without allowing one clinic's preferences to fragment the core product.
5. Establish a measurable acquisition, trial, conversion, and retention process.
