# Release and Recovery

Dental SaaS and Super Admin are independent repositories and release units. A shared feature may require an ordered Worker/API release and frontend release, but each repository keeps its own verification evidence.

## Release rule

- Verify the exact branch, commit, environment, configuration source, and migration requirement.
- Run the owning repository's typecheck, lint, tests where available, and environment-appropriate build.
- Treat staging deployment, production deployment, data migration, and live acceptance as separate authorized actions.
- Record the deployed commit and direct health/acceptance evidence.

## Recovery rule

- Stop further writes or rollout when continuing could deepen impact.
- Identify the affected tenant, resource, schema version, and exact release.
- Prefer a tested forward correction when it preserves audit history.
- Restore only from identified, validated backup evidence and follow tenant-scoped procedures.
- Record what was recovered, what was not, and how correctness was checked.

Detailed deployment guidance lives under `docs/operations/`; detailed backup design is in `docs/system/detailed-architecture/05-backup-recovery-and-retention.md`.
