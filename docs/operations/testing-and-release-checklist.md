# Testing and Release Checklist

Choose checks proportional to the change. A deployment requires broader evidence than a Markdown-only change.

## Local baseline

From repository root:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build:local
```

`npm run test:local` runs typecheck, lint, both workspace test suites, and the local frontend build. Use `npm run build:staging` when staging frontend configuration matters.

## Targeted checks

- Frontend pure behavior: feature/shared Vitest tests.
- Worker business behavior: relevant `apps/platform-worker/test/<domain>` tests.
- New protected endpoint: update `workerAuthMatrix.test.ts`.
- Migration: apply to an isolated local database and test old-to-new data behavior.
- UI overlay/navigation: body scroll, dirty-navigation, route serialization, refresh, and responsive acceptance.
- Permissions: test allowed and denied roles at the Worker, plus presentation in the frontend.
- Mutation: test validation, idempotent replay, stale row version, and audit/lifecycle effect.

## Staging release evidence

- Source SHA matches remote staging branch.
- Required GitHub workflow succeeds for that SHA.
- Worker health returns HTTP 200 and expected environment/status.
- Frontend URL returns HTTP 200 after frontend deployment.
- Authenticated readonly acceptance passes with a disposable staging account.
- Write acceptance/E2E is explicit and cleans or records synthetic facts according to its design.
- Role-specific browser acceptance covers admin, doctor, and reception paths affected by the release.
- No production resource was contacted by staging tests.

## Production gate

- Approved staging evidence exists.
- Production branch contains the reviewed release.
- Production build contains no staging/localhost references.
- Backup/recovery evidence is current.
- Migration/backward-compatibility order is understood.
- Exact production workflow confirmation is authorised.
- Post-release health, authentication, role, tenant isolation, and critical clinic workflows are checked.

Never mark a check passed based only on intent or a previous unrelated run.
