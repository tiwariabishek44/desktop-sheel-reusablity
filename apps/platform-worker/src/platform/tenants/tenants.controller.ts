import type { Env } from "../../shared/env";
import { fail, json } from "../../shared/http";
import type { PlatformActor } from "../auth/platformAuth";
import { TenantRow, TrialRow, TrialEventRow, LeadStatus, LeadRow, BillingStatus, BillingRow, DomainStatus, DomainRow, HistoryRow, schemaVersion, clinicLoginEmailPattern, tenantIdPattern, nepalDistrictKeys, now, recordOperationLog, hash, hashBytes, body, text, dateOnly, today, dateAfter, amount, oneOf, optionalText, normalisedDomain, base64Bytes, dispatchProvisioner, tenantDetail, idempotentReplay } from "../platformSupport";

export async function listTenants(request: Request, env: Env): Promise<Response> {
  const rows = await env.CONTROL_DB.prepare(
    "SELECT t.tenant_id, t.clinic_name, t.contact_name, t.contact_email, t.contact_phone, t.address, t.district_key, t.status, d.state AS provisioning_status, u.username AS admin_username, u.display_name AS admin_display_name, t.created_at FROM tenants t JOIN tenant_databases d ON d.tenant_id = t.tenant_id JOIN clinic_users u ON u.tenant_id = t.tenant_id AND u.role = 'admin' ORDER BY t.created_at DESC",
  ).all<TenantRow & { provisioning_status: string; admin_username: string; admin_display_name: string }>();

  return json({
    tenants: rows.results.map((row) => ({
      tenantId: row.tenant_id,
      clinicName: row.clinic_name,
      contactName: row.contact_name,
      contactEmail: row.contact_email,
      contactPhone: row.contact_phone,
      address: row.address,
      districtKey: row.district_key,
      status: row.status,
      provisioningStatus: row.provisioning_status === "requested" ? "awaiting_provisioner" : row.provisioning_status,
      adminUsername: row.admin_username,
      adminDisplayName: row.admin_display_name,
      createdAt: row.created_at,
    })),
  }, request, env);
}

export async function createTenant(request: Request, env: Env, actor: PlatformActor): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key");
  if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const clinicName = text(input, "clinicName", 140); const contactName = text(input, "contactName", 140); const contactEmail = text(input, "contactEmail", 254); const adminName = text(input, "adminName", 140); const adminUsername = text(input, "adminUsername", 48)?.toLowerCase();
  const adminPassword = typeof input.adminPassword === "string" ? input.adminPassword : "";
  const contactPhone = typeof input.contactPhone === "string" ? input.contactPhone.trim().slice(0, 48) || null : null; const address = typeof input.address === "string" ? input.address.trim().slice(0, 500) || null : null; const districtKey = typeof input.districtKey === "string" ? input.districtKey.trim().toLowerCase() : "";
  if (!clinicName || !contactName || !contactEmail || !contactEmail.includes("@") || !nepalDistrictKeys.has(districtKey) || !adminName || !adminUsername || !clinicLoginEmailPattern.test(adminUsername)) return fail(request, env, 422, "invalid_tenant", "Provide clinic/contact details, a Nepal district, and a login email ending in @sphirontech.com.");
  if (adminPassword.length < 8 || adminPassword.length > 128) return fail(request, env, 422, "invalid_admin_password", "The first clinic-admin password must be between 8 and 128 characters.");
  if (!env.INITIAL_LOGIN_HANDOFF_KEY) return fail(request, env, 503, "credential_encryption_unavailable", "Secure clinic-admin credential handling is not configured.");
  let encryptedPassword: string; let passwordIv: string;
  try {
    const keyBytes = base64Bytes(env.INITIAL_LOGIN_HANDOFF_KEY);
    if (keyBytes.byteLength !== 32) throw new Error("invalid_encryption_key");
    const encryptionKey = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, encryptionKey, new TextEncoder().encode(JSON.stringify({ loginEmail: adminUsername, password: adminPassword }))));
    let encryptedBinary = ""; encrypted.forEach((byte) => { encryptedBinary += String.fromCharCode(byte); });
    let ivBinary = ""; iv.forEach((byte) => { ivBinary += String.fromCharCode(byte); });
    encryptedPassword = btoa(encryptedBinary);
    passwordIv = btoa(ivBinary);
  } catch {
    return fail(request, env, 503, "credential_encryption_unavailable", "Secure clinic-admin credential handling is not configured.");
  }
  const requestHash = await hash({ clinicName, contactName, contactEmail, contactPhone, address, districtKey, adminName, adminUsername }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.tenant.create", key, requestHash);
  if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different tenant details.");
  if (replay) return json(replay.response, request, env, replay.status);
  if (await env.CONTROL_DB.prepare("SELECT clinic_user_id FROM clinic_users WHERE username = ?").bind(adminUsername).first()) return fail(request, env, 409, "username_taken", "That clinic username is already in use.");
  const timestamp = now(); const tenantId = crypto.randomUUID(); const clinicUserId = crypto.randomUUID(); const operationId = crypto.randomUUID(); const credentialExpiresAt = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
  const responseBody: Record<string, unknown> = { tenant: { tenantId, clinicName, contactName, contactEmail, contactPhone, address, districtKey, status: "draft", provisioningStatus: "awaiting_provisioner", adminUsername, r2Prefix: `tenants/${tenantId}`, createdAt: timestamp }, clinicUser: { clinicUserId, displayName: adminName, username: adminUsername, firebaseUid: null, role: "admin", status: "disabled" }, database: { state: "requested", databaseName: null, bindingName: null }, schema: { expectedSchemaVersion: schemaVersion, observedSchemaVersion: null, status: "pending" }, operations: [{ operationId, operationType: "create_tenant", status: "completed", createdAt: timestamp }] };
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("INSERT INTO tenants (tenant_id, clinic_name, contact_name, contact_email, contact_phone, address, district_key, status, r2_prefix, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)").bind(tenantId, clinicName, contactName, contactEmail, contactPhone, address, districtKey, `tenants/${tenantId}`, timestamp, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO clinic_users (clinic_user_id, tenant_id, display_name, username, firebase_uid, role, status, identity_status, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, 'admin', 'disabled', 'pending', ?, ?)").bind(clinicUserId, tenantId, adminName, adminUsername, timestamp, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO tenant_databases (tenant_id, state, created_at, updated_at) VALUES (?, 'requested', ?, ?)").bind(tenantId, timestamp, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO tenant_schema_status (tenant_id, expected_schema_version, observed_schema_version, status, updated_at) VALUES (?, ?, NULL, 'pending', ?)").bind(tenantId, schemaVersion, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_operations (operation_id, tenant_id, operation_type, status, actor_uid, idempotency_key, request_fingerprint, created_at, updated_at) VALUES (?, ?, 'create_tenant', 'completed', ?, ?, ?, ?, ?)").bind(operationId, tenantId, actor.firebaseUid, key, requestHash, timestamp, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO initial_login_handoffs (tenant_id, operation_id, encrypted_payload, iv, expires_at, consumed_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)").bind(tenantId, operationId, encryptedPassword, passwordIv, credentialExpiresAt, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_created', ?, ?, ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ clinicName, districtKey, adminUsername }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.tenant.create', ?, ?, ?, 201, ?)").bind(actor.firebaseUid, key, requestHash, JSON.stringify(responseBody), timestamp),
  ]);
  return json(responseBody, request, env, 201);
}
