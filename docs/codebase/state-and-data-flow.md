# State and Data Flow

## Browser state

Three kinds of frontend state are intentionally separate:

- Session state: Firebase identity plus the Worker-provided clinic session.
- Route state: stable workspace, filter, selected-record, and paging values serialized by `clinicRouteState.ts`.
- Draft state: unsaved clinical/form state held inside the owning feature and guarded from accidental navigation.

Do not place tokens, passwords, clinical drafts, or large objects in URL parameters.

## Read flow

```text
component/hook
  -> feature api.ts
  -> shared clinicRequest
  -> Worker controller
  -> service authorization/business rules
  -> repository prepared query
  -> mapped API response
  -> feature state/render
```

Page refresh should re-fetch the active workspace's authoritative data. Use the existing Clinic Page Refresh mechanism and expose a feature refresh callback rather than reloading the entire browser unless required.

## Write flow

```text
validated UI draft
  -> feature mutation adapter
  -> bearer token + idempotency key/row version
  -> Worker controller/service
  -> authorised D1 command/batch
  -> persisted response
  -> refresh or deterministic local reconciliation
```

Do not display optimistic success when the Worker has not confirmed persistence. Treat conflict responses as a request to reload current state and let the user reconcile.

## Consistency

- Use row versions for mutable records.
- Use stable command IDs/idempotency keys for retryable create/ledger/clinical commands.
- Use server-returned timestamps and identifiers as authority.
- Avoid duplicate caches across shell and feature layers unless invalidation is explicit.
