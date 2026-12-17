# Error Handling

## API errors

Worker failures use an HTTP status plus a safe structured code/message. The shared frontend transport converts these into `ClinicApiError`.

Typical categories:

- `401` — authentication missing or invalid.
- `403` — authenticated identity lacks application access/capability.
- `404` — tenant-scoped record not found.
- `409` — idempotency, lifecycle, or optimistic-concurrency conflict.
- `422` — validated request is structurally or semantically invalid.
- `503` — tenant, schema, binding, or dependent service unavailable.

Use the domain's existing code vocabulary. Do not make frontend behavior depend on matching free-form error messages.

## User presentation

- Field errors should stay near the field when actionable.
- Operation failures should use the shared feedback/snackbar patterns.
- Destructive or irreversible operations require explicit confirmation and clear consequences.
- Loading indicators must be scoped to the active operation and must always clear on failure.
- Preserve an unsaved draft after a recoverable API failure.

## Logging and privacy

Log safe identifiers such as request ID, tenant UUID, route, deployment SHA, and safe error code when needed. Do not log patient payloads, passwords, bearer tokens, service-account JSON, encryption keys, or one-time handoff credentials.

Infrastructure error text should be retained in protected operator evidence when required, but responses to the browser must remain safe and bounded.
