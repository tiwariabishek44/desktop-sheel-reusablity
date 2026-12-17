# Rollback and Recovery

Rollback and tenant recovery are different operations.

## Application rollback

- Identify the last known-good commit and its database compatibility.
- Frontend rollback is a deliberate rebuild/redeploy of a known-good production or staging revision to the same Hosting target.
- Worker rollback is a deliberate redeploy of a known-good revision with the complete current tenant binding manifest.
- Never roll back by removing tenant bindings that were created after the old application commit.
- D1 migrations are additive and normally not reversed. Deploy code compatible with the migrated schema or write a new corrective migration.

## Tenant recovery

Use the backup manifest and recovery tooling for one affected tenant:

1. Contain writes if integrity/isolation is uncertain.
2. Identify a verified backup manifest and its key version.
3. Restore into a disposable/replacement Clinic D1, not over the live database.
4. Verify schema, table counts, object checksums, and authorised access.
5. Update only the affected tenant's Control D1 binding under a recorded recovery operation.
6. Deploy the complete Worker binding manifest.
7. Verify the tenant before returning it to active state.

## Destructive boundaries

Deleting a D1 database, R2 object prefix, Firebase user, backup, or tenant record requires an exact target, dependency review, backup/retention review, and explicit authorization. Prefer recoverable isolation/disablement over deletion during diagnosis.

Detailed design: `docs/system/detailed-architecture/05-backup-recovery-and-retention.md` and `docs/operations/runbooks/STAGING_OPERATIONS_RUNBOOK.md`.
