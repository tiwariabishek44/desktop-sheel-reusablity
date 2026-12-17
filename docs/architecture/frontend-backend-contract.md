# Frontend–Backend Contract

## Transport contract

The clinic frontend sends HTTPS requests to the configured Worker base URL. Protected requests use `Authorization: Bearer <Firebase ID token>`. JSON mutations use `Content-Type: application/json`; command endpoints commonly require an `Idempotency-Key` header.

The shared frontend client in `apps/clinic-web/src/shared/api/httpClient.ts` provides:

- no-store fetch behavior;
- Firebase bearer-token attachment;
- normalized `ClinicApiError` with HTTP status, safe code, and message;
- authenticated blob download support.

Feature API modules should use that transport rather than reimplementing token/error handling.

## Contract placement

- Feature-local request and view types stay beside the feature when only the frontend uses them.
- Worker row types stay inside the backend domain and must not leak to the browser.
- Stable concepts shared by multiple packages may be exported from `packages/api-contracts`.
- Database column names are not public API field names. Controllers/services map persistence rows to API objects.

## Mutation contract

A safe mutation normally includes:

- server-side capability enforcement;
- validated input and bounded strings/files;
- an idempotency key when retry could duplicate a fact;
- expected row version when modifying mutable state;
- a stable safe error code;
- audit/actor attribution where the domain requires it;
- a frontend refresh or local state update that reflects the persisted response.

## Change checklist

When changing a contract:

1. Locate all frontend callers and backend routes.
2. Update shared contracts only if the type is truly cross-package.
3. Update route/auth matrix coverage.
4. Add service/controller tests for success, denial, validation, replay, and conflict as relevant.
5. Update the feature workflow and API documentation if externally visible behavior changed.

The executable route inventory in `apps/platform-worker/test/route-contract/workerAuthMatrix.test.ts` is the best first check for protected route drift.
