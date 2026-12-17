# System Overview

The platform has two user-facing applications over one shared control and data architecture.

```text
Clinic users                         Platform operators
     |                                      |
Dental SaaS clinic web                Super Admin web
     |                                      |
     +---------- Firebase Auth -------------+
                     |
              Cloudflare Worker API
              /v1/clinic/*  /v1/platform/*
                     |
       +-------------+----------------+
       |                              |
   Control D1                one Clinic D1 per tenant
tenant/access/commercial      clinical and operational data
       |                              |
       +---------- private R2 --------+
```

## Ownership

- `apps/clinic-web` owns clinic workflows and presentation.
- `apps/platform-worker` owns the trusted API, authentication enforcement, tenant resolution, D1 access, R2 access, provisioning, upgrades, and backups.
- `packages/api-contracts` owns shared compile-time API contracts.
- The separate Super Admin repository owns the private platform-operator UI and its operator workflows.

Super Admin does not contain a second backend. It calls the platform routes owned by the Dental SaaS Worker.

## Data boundary

Control D1 stores tenant routing, identity mappings, provisioning state, and platform/commercial records. Each clinic has its own Clinic D1 for patient, clinical, clinic-finance, inventory, appointment, and operational data. Private objects use tenant-scoped R2 keys and authenticated Worker access.

Firebase provides identity and static hosting; it is not the clinical system of record.

## Trust boundaries

- A browser never chooses a D1 binding or supplies a trusted tenant database identifier.
- The Worker resolves authenticated identities through Control D1 and selects the authorized tenant binding.
- Platform operators and clinic users use separate authorization paths.
- Private objects are available only through authenticated Worker operations, never through an open public R2 bucket.
- The backend enforces authorization; frontend visibility is presentation, not permission.

Detailed architecture and data-model contracts are indexed in
[`detailed-architecture/00-canonical-architecture-index.md`](detailed-architecture/00-canonical-architecture-index.md).
