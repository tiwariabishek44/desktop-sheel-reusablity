# Directory Map

```text
dental-saas/
├── apps/
│   ├── clinic-web/                 clinic Browser Edition and retained Next.js sources
│   │   ├── environments/           local/staging flavour inputs
│   │   ├── browser-edition/        static shell and first-party clinic modules
│   │   ├── scripts/                flavour launcher and static builders
│   │   └── src/
│   │       ├── app/                route entry points
│   │       ├── shell/              authenticated workspace/navigation/session
│   │       ├── features/           clinic business domains
│   │       └── shared/             transport/config/dates/money/reusable UI
│   ├── mobile-view/                 separate narrow-screen frontend UI workspace
│   └── platform-worker/            Cloudflare Worker and operations
│       ├── migrations/control/     Control D1 migrations
│       ├── migrations/clinic/      per-tenant Clinic D1 migrations
│       ├── operations/             privileged operational scripts
│       ├── src/clinic/             tenant-scoped API domains
│       ├── src/platform/           control-plane API domains
│       ├── src/shared/             Worker infrastructure/security helpers
│       └── test/                   Worker unit/contract tests
├── packages/api-contracts/         cross-workspace TypeScript contracts
├── .github/workflows/              staging/production operations
├── AGENTS.md                       Codex entry instructions
└── package.json                    npm workspace commands
```

## Placement test

- Is it a browser feature used by one clinic domain? Put it in `apps/clinic-web/src/features/<domain>`.
- Is it the separately implemented narrow-screen clinic interface? Put it in `apps/mobile-view`; the Browser Edition root selects it at widths up to 760px.
- Is it authenticated workspace composition, route state, or navigation? Put it in `apps/clinic-web/src/shell`.
- Is it domain-neutral frontend infrastructure or reused UI? Put it in `apps/clinic-web/src/shared`.
- Is it a clinic API operation? Put it in `apps/platform-worker/src/clinic/<domain>`.
- Is it tenant/platform administration? Put it in `apps/platform-worker/src/platform/<domain>`.
- Is it low-level Worker infrastructure? Put it in `apps/platform-worker/src/shared`.
- Is it a privileged operator procedure? Put executable logic in Worker `operations/` and maintained human guidance in `docs/operations/`.

Shared documentation lives outside the code repository under the workspace-level
`docs/` directory.
