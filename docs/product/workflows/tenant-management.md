# Tenant Management Workflow

Tenant management is performed by the separate Super Admin application through this repository's platform API.

## Lifecycle

1. An enabled platform administrator creates a tenant record in Control D1.
2. Clinic identity, contact, district, initial admin request, operator-confirmed password, and logo metadata are submitted. The password is immediately encrypted into a short-lived bootstrap record and is never returned.
3. Provisioning is queued through the restricted GitHub/operations path.
4. The provisioner creates a Clinic D1, applies clinic migrations, creates the Worker binding, decrypts the bootstrap credential, provisions the initial Firebase clinic identity, and deletes the bootstrap record.
5. Binding deployment makes the complete tenant binding manifest active.
6. The tenant becomes active only after required steps and schema state succeed.
7. The clinic owner signs in with the login email and password that the operator supplied during tenant creation.

## Safety rules

- Tenant creation in Control D1 is not the same as successful provisioning.
- Provisioning all tenants shares a Worker binding manifest lock; concurrent deployments can otherwise lose a binding.
- A failed tenant remains explicit and must not be presented as active.
- Never return the first-admin password in any platform response or write it to audit/log records.
- Production provisioning uses the production branch, environment, Control D1, Firebase project, and naming prefix.

Sources: `apps/platform-worker/src/platform/`, `apps/platform-worker/operations/provision-tenant.mjs`, and `docs/system/detailed-architecture/03-control-d1-and-tenant-provisioning.md`.
