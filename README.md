# DentMitra Dental SaaS

Clinic-facing dental-management application plus the shared Cloudflare platform backend.

```text
apps/clinic-web         Next.js clinic frontend
apps/platform-worker   Worker API, tenant routing, D1/R2, provisioning and operations
packages/api-contracts Shared compile-time contracts
```

## Local commands

```bash
npm ci
npm run dev:local
npm run worker:dev:local
npm run typecheck
npm run lint
npm test
npm run build:local
```

Project documentation and tickets live in this repository:

- Start with [`docs/README.md`](docs/README.md).
- Ticket workflow: [`tickets/README.md`](tickets/README.md).
- Project instructions: [`AGENTS.md`](AGENTS.md).

The browser never connects directly to D1 or private R2. The Cloudflare Worker validates identity, resolves the authorized tenant, and mediates protected data and files.
