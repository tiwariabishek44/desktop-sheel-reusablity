# Architecture

## Current production-oriented design

- The clinic Browser Edition and retained Next.js frontend sources are hosted or developed with Firebase Hosting.
- Firebase Authentication issues browser identity tokens.
- A central Cloudflare Worker verifies identity, resolves authorization and tenant membership, and exposes clinic and platform APIs.
- Control D1 stores cross-tenant platform metadata.
- Every tenant receives a separate Clinic D1 database.
- Private R2 stores tenant-scoped media, onboarding assets, and encrypted backup objects.

The browser must never select a trusted D1 binding or receive database, R2, deployment, backup, or provisioning credentials.

## Why this can serve the first 100 clinics

The one-database-per-clinic design provides strong isolation, bounded migrations, simpler per-clinic recovery, and predictable tenant routing. At this scale, operational maturity is more likely to be the limiting factor than the basic topology. The required investments are automated onboarding and schema upgrades, tested restore procedures, monitoring, auditability, support processes, and capacity evidence from real usage.

The architecture is not a promise of unlimited scale. Review Worker limits, D1 behavior, binding strategy, hot-clinic workloads, R2 usage, and operational load as measured adoption grows.

## Detailed contracts

The detailed architecture and data-model documents are indexed in [detailed-architecture/00-canonical-architecture-index.md](detailed-architecture/00-canonical-architecture-index.md). Architecture decisions for the clinic product are recorded under `docs/decisions/`.
