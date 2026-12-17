# Security and Backups

## Security invariants

- Firebase identity is verified by the Worker before protected work.
- Tenant and capability authorization is enforced server-side.
- The browser cannot choose trusted D1 bindings or directly access private R2.
- Platform-admin authorization and clinic-user authorization remain separate.
- Clinical and financial changes should be auditable; corrections and explicit state transitions are preferred over destructive rewrites.
- Documentation and logs must not contain credentials or real patient data.

## Backup expectations

- Control D1 and every active Clinic D1 require defined backup coverage.
- Backup success must be monitored; object existence alone is not restore proof.
- Restore exercises must validate integrity, tenant scoping, encryption/key availability, and application compatibility.
- Retention and deletion rules must reflect legal, contractual, and clinic requirements before scaling onboarding.

The detailed design is in `docs/system/detailed-architecture/05-backup-recovery-and-retention.md`. Live readiness must be established with current evidence.
