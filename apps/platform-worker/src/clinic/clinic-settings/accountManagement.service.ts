import type { TenantBoundEnv } from "../../shared/env";
import { setFirebaseUserPassword } from "../../shared/firebaseAdmin";
import type { AccountActor, AccountCommand, ClinicProfile, ClinicProfileUpdate, ClinicUserAccount } from "./accountManagement.types";
import { requireClinicCapability } from "../auth/clinicAccess";

export class AccountManagementError extends Error {
  constructor(readonly status: 403 | 404 | 409 | 422 | 503, readonly code: string, message: string) { super(message); }
}

const text = (value: unknown, key: string, max: number, required = false): string | null => {
  if (value === null || value === undefined || value === "") {
    if (required) throw new AccountManagementError(422, "invalid_account_input", `${key} is required.`);
    return null;
  }
  if (typeof value !== "string" || value.trim().length > max) throw new AccountManagementError(422, "invalid_account_input", `${key} is invalid.`);
  return value.trim();
};
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AccountManagementError(422, "invalid_account_input", "A valid request body is required.");
  return value as Record<string, unknown>;
};
const version = (value: unknown): number => {
  if (!Number.isInteger(value) || (value as number) < 1) throw new AccountManagementError(422, "invalid_account_input", "expectedRowVersion is required.");
  return value as number;
};
const email = (value: unknown, key: string): string => {
  const result = text(value, key, 254, true) as string;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw new AccountManagementError(422, "invalid_account_input", `${key} must be an email address.`);
  return result.toLowerCase();
};
const LOGIN_DOMAIN = "sphirontech.com";
const LOGIN_SUFFIX = `@${LOGIN_DOMAIN}`;

export const canonicalClinicLoginEmail = (value: unknown): string => {
  const raw = text(value, "loginName", 254, true)!.toLowerCase();
  const local = raw.endsWith(LOGIN_SUFFIX) ? raw.slice(0, -LOGIN_SUFFIX.length) : raw;
  if (local.includes("@")) throw new AccountManagementError(422, "invalid_account_input", "Enter only the login name, without an email domain.");
  const slug = local.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug || slug.length > 64) throw new AccountManagementError(422, "invalid_account_input", "loginName must contain letters or numbers and be at most 64 characters.");
  return `${slug}${LOGIN_SUFFIX}`;
};
const password = (value: unknown): string => {
  const result = text(value, "password", 128, true) as string;
  if (result.length < 8) throw new AccountManagementError(422, "invalid_account_input", "password must be at least 8 characters.");
  return result;
};

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function clinicReplay<T>(actor: AccountActor, scope: string, command: AccountCommand, requestFingerprint: string): Promise<T | null> {
  const row = await actor.clinicDatabase.prepare("SELECT request_fingerprint, response_json FROM clinic_command_receipts WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?").bind(actor.clinicUserId, scope, command.idempotencyKey).first<{ request_fingerprint: string; response_json: string }>();
  if (!row) return null;
  if (row.request_fingerprint !== requestFingerprint) throw new AccountManagementError(409, "account_idempotency_conflict", "This request key was already used with different account details.");
  return JSON.parse(row.response_json) as T;
}

async function controlReplay<T>(actor: AccountActor, env: TenantBoundEnv, scope: string, command: AccountCommand, requestFingerprint: string): Promise<T | null> {
  const row = await env.CONTROL_DB.prepare("SELECT request_fingerprint, response_json FROM idempotency_records WHERE actor_uid = ? AND command_scope = ? AND idempotency_key = ?").bind(actor.firebaseUid, scope, command.idempotencyKey).first<{ request_fingerprint: string; response_json: string }>();
  if (!row) return null;
  if (row.request_fingerprint !== requestFingerprint) throw new AccountManagementError(409, "account_idempotency_conflict", "This request key was already used with different account details.");
  return JSON.parse(row.response_json) as T;
}

export function parseClinicProfileUpdate(value: unknown): ClinicProfileUpdate {
  const input = object(value);
  const timezone = text(input.timezone, "timezone", 80, true) as string;
  const currency = text(input.currency, "currency", 3, true) as string;
  const patientNumberPrefix = (text(input.patientNumberPrefix, "patientNumberPrefix", 12, true) as string).toUpperCase();
  if (!/^[A-Z0-9-]{1,12}$/.test(patientNumberPrefix)) throw new AccountManagementError(422, "invalid_account_input", "patientNumberPrefix may contain uppercase letters, numbers, and hyphens.");
  return {
    displayName: text(input.displayName, "displayName", 160, true) as string,
    legalName: text(input.legalName, "legalName", 200),
    address: text(input.address, "address", 500),
    phone: text(input.phone, "phone", 40),
    email: input.email ? email(input.email, "email") : null,
    timezone,
    currency,
    patientNumberPrefix,
    expectedRowVersion: version(input.expectedRowVersion),
  };
}

export async function readClinicProfile(actor: AccountActor): Promise<ClinicProfile> {
  const row = await actor.clinicDatabase.prepare("SELECT clinic_display_name, legal_name, address, phone, email, timezone, currency, patient_number_prefix, row_version FROM clinic_profile WHERE id = 1").first<{
    clinic_display_name: string; legal_name: string | null; address: string | null; phone: string | null; email: string | null; timezone: string; currency: string; patient_number_prefix: string; row_version: number;
  }>();
  if (!row) throw new AccountManagementError(503, "clinic_profile_unavailable", "Clinic profile is unavailable.");
  return { displayName: row.clinic_display_name, legalName: row.legal_name, address: row.address, phone: row.phone, email: row.email, timezone: row.timezone, currency: row.currency, patientNumberPrefix: row.patient_number_prefix, rowVersion: row.row_version };
}

export async function updateClinicProfile(actor: AccountActor, input: ClinicProfileUpdate, command: AccountCommand): Promise<ClinicProfile> {
  requireClinicCapability(actor, "clinic_profile.manage");
  const scope = "clinic.profile.update";
  const requestFingerprint = await fingerprint(input);
  const replay = await clinicReplay<ClinicProfile>(actor, scope, command, requestFingerprint);
  if (replay) return replay;
  const current = await readClinicProfile(actor);
  if (current.rowVersion !== input.expectedRowVersion) throw new AccountManagementError(409, "clinic_profile_conflict", "The clinic profile changed. Reload and try again.");
  const timestamp = new Date().toISOString();
  const result: ClinicProfile = { displayName: input.displayName, legalName: input.legalName, address: input.address, phone: input.phone, email: input.email, timezone: input.timezone, currency: input.currency, patientNumberPrefix: input.patientNumberPrefix, rowVersion: input.expectedRowVersion + 1 };
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare("UPDATE clinic_profile SET clinic_display_name = ?, legal_name = ?, address = ?, phone = ?, email = ?, timezone = ?, currency = ?, patient_number_prefix = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE id = 1 AND row_version = ?").bind(input.displayName, input.legalName, input.address, input.phone, input.email, input.timezone, input.currency, input.patientNumberPrefix, timestamp, actor.clinicUserId, input.expectedRowVersion),
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, 'clinic_profile_updated', 'clinic_profile', '1', ?, ?, ? WHERE EXISTS (SELECT 1 FROM clinic_profile WHERE id = 1 AND row_version = ? AND updated_at = ?)").bind(crypto.randomUUID(), actor.clinicUserId, command.requestId, JSON.stringify({ displayName: input.displayName }), timestamp, result.rowVersion, timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 200, ? WHERE EXISTS (SELECT 1 FROM clinic_profile WHERE id = 1 AND row_version = ? AND updated_at = ?)").bind(actor.clinicUserId, scope, command.idempotencyKey, requestFingerprint, JSON.stringify(result), timestamp, result.rowVersion, timestamp),
  ]);
  if (batch[0].meta.changes !== 1) throw new AccountManagementError(409, "clinic_profile_conflict", "The clinic profile changed. Reload and try again.");
  return result;
}

function requireAdmin(actor: AccountActor): void {
  requireClinicCapability(actor, "clinic_users.manage");
}

export async function listClinicUsers(actor: AccountActor, env: TenantBoundEnv): Promise<ClinicUserAccount[]> {
  requireAdmin(actor);
  const result = await env.CONTROL_DB.prepare("SELECT clinic_user_id, display_name, username, role, status, identity_status, row_version FROM clinic_users WHERE tenant_id = ? ORDER BY role, display_name COLLATE NOCASE").bind(actor.tenantId).all<{
    clinic_user_id: string; display_name: string; username: string; role: ClinicUserAccount["role"]; status: ClinicUserAccount["status"]; identity_status: ClinicUserAccount["identityStatus"]; row_version: number;
  }>();
  return result.results.map((row) => ({ clinicUserId: row.clinic_user_id, displayName: row.display_name, username: row.username, role: row.role, status: row.status, identityStatus: row.identity_status, rowVersion: row.row_version }));
}

async function firebaseSignup(env: TenantBoundEnv, username: string, password: string, recoverExisting: boolean): Promise<string> {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: username, password, returnSecureToken: false }) });
  const payload = await response.json().catch(() => null) as { localId?: string; error?: { message?: string } } | null;
  if (response.ok && payload?.localId) return payload.localId;
  if (payload?.error?.message === "EMAIL_EXISTS" && recoverExisting) {
    const recovery = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: username, password, returnSecureToken: true }) });
    const recovered = await recovery.json().catch(() => null) as { localId?: string } | null;
    if (recovery.ok && recovered?.localId) return recovered.localId;
  }
  if (payload?.error?.message === "EMAIL_EXISTS") throw new AccountManagementError(409, "clinic_user_conflict", "That login email already exists.");
  throw new AccountManagementError(503, "clinic_identity_unavailable", "The login identity could not be created.");
}

export async function createClinicUser(actor: AccountActor, env: TenantBoundEnv, value: unknown, command: AccountCommand): Promise<ClinicUserAccount> {
  requireAdmin(actor);
  const input = object(value);
  const displayName = text(input.displayName, "displayName", 160, true) as string;
  const username = canonicalClinicLoginEmail(input.loginName);
  const permanentPassword = password(input.password);
  if (input.role !== "doctor" && input.role !== "reception") throw new AccountManagementError(422, "invalid_account_input", "role must be doctor or reception.");
  // Never persist the password or password-derived material in an idempotency
  // fingerprint. A replay returns the original successful account response.
  const normalized = { displayName, username, role: input.role };
  const scope = "clinic.user.create";
  const requestFingerprint = await fingerprint(normalized);
  const replay = await controlReplay<ClinicUserAccount>(actor, env, scope, command, requestFingerprint);
  if (replay) return replay;
  const existing = await env.CONTROL_DB.prepare("SELECT clinic_user_id, tenant_id, display_name, role, status, identity_status FROM clinic_users WHERE username = ?").bind(username).first<{ clinic_user_id: string; tenant_id: string; display_name: string; role: string; status: string; identity_status: string }>();
  const recoverExisting = Boolean(existing && existing.tenant_id === actor.tenantId && existing.identity_status === "pending" && existing.status === "disabled" && existing.display_name === displayName && existing.role === input.role);
  if (existing && !recoverExisting) throw new AccountManagementError(409, "clinic_user_conflict", "That login email is already in use.");
  const clinicUserId = existing?.clinic_user_id ?? crypto.randomUUID();
  const timestamp = new Date().toISOString();
  if (!existing) await env.CONTROL_DB.prepare("INSERT INTO clinic_users (clinic_user_id, tenant_id, display_name, username, firebase_uid, role, status, identity_status, created_at, updated_at, row_version) VALUES (?, ?, ?, ?, NULL, ?, 'disabled', 'pending', ?, ?, 1)").bind(clinicUserId, actor.tenantId, displayName, username, input.role, timestamp, timestamp).run();
  let firebaseUid: string;
  try { firebaseUid = await firebaseSignup(env, username, permanentPassword, recoverExisting); }
  catch (cause) {
    if (!recoverExisting && cause instanceof AccountManagementError && cause.status === 409) await env.CONTROL_DB.prepare("DELETE FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND identity_status = 'pending' AND firebase_uid IS NULL").bind(clinicUserId, actor.tenantId).run();
    throw cause;
  }
  const result: ClinicUserAccount = { clinicUserId, displayName, username, role: input.role, status: "enabled", identityStatus: "linked", rowVersion: 2 };
  const batch = await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("UPDATE clinic_users SET firebase_uid = ?, status = 'enabled', identity_status = 'linked', updated_at = ?, row_version = row_version + 1 WHERE clinic_user_id = ? AND tenant_id = ? AND identity_status = 'pending' AND row_version = 1").bind(firebaseUid, timestamp, clinicUserId, actor.tenantId),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) SELECT ?, ?, ?, 'clinic_user_created', ?, ?, ? WHERE EXISTS (SELECT 1 FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND identity_status = 'linked' AND row_version = 2)").bind(crypto.randomUUID(), actor.tenantId, actor.firebaseUid, command.requestId, JSON.stringify({ clinicUserId, role: input.role }), timestamp, clinicUserId, actor.tenantId),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 201, ? WHERE EXISTS (SELECT 1 FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND identity_status = 'linked' AND row_version = 2)").bind(actor.firebaseUid, scope, command.idempotencyKey, requestFingerprint, JSON.stringify(result), timestamp, clinicUserId, actor.tenantId),
  ]);
  if (batch[0].meta.changes !== 1) {
    const afterRace = await controlReplay<ClinicUserAccount>(actor, env, scope, command, requestFingerprint);
    if (afterRace) return afterRace;
    throw new AccountManagementError(409, "clinic_user_conflict", "The login was created but its clinic link needs reconciliation before retrying.");
  }
  return result;
}

export async function updateClinicUser(actor: AccountActor, env: TenantBoundEnv, clinicUserId: string, value: unknown, command: AccountCommand): Promise<ClinicUserAccount> {
  requireAdmin(actor);
  const input = object(value);
  if (clinicUserId === actor.clinicUserId && input.status === "disabled") throw new AccountManagementError(422, "invalid_account_input", "You cannot disable your own account.");
  if (input.role !== "doctor" && input.role !== "reception") throw new AccountManagementError(422, "invalid_account_input", "Only doctor and reception accounts can be changed here.");
  if (input.status !== "enabled" && input.status !== "disabled") throw new AccountManagementError(422, "invalid_account_input", "status is invalid.");
  const displayName = text(input.displayName, "displayName", 160, true) as string;
  const expected = version(input.expectedRowVersion);
  const normalized = { clinicUserId, displayName, role: input.role, status: input.status, expectedRowVersion: expected };
  const scope = `clinic.user.update.${clinicUserId}`;
  const requestFingerprint = await fingerprint(normalized);
  const replay = await controlReplay<ClinicUserAccount>(actor, env, scope, command, requestFingerprint);
  if (replay) return replay;
  const current = await env.CONTROL_DB.prepare("SELECT username, identity_status, row_version FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND role != 'admin'").bind(clinicUserId, actor.tenantId).first<{ username: string; identity_status: ClinicUserAccount["identityStatus"]; row_version: number }>();
  if (!current || current.row_version !== expected) throw new AccountManagementError(409, "clinic_user_conflict", "The user changed or cannot be managed here. Reload and try again.");
  const timestamp = new Date().toISOString();
  const result: ClinicUserAccount = { clinicUserId, displayName, username: current.username, role: input.role, status: input.status, identityStatus: current.identity_status, rowVersion: expected + 1 };
  const batch = await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("UPDATE clinic_users SET display_name = ?, role = ?, status = ?, updated_at = ?, row_version = row_version + 1 WHERE clinic_user_id = ? AND tenant_id = ? AND role != 'admin' AND row_version = ?").bind(displayName, input.role, input.status, timestamp, clinicUserId, actor.tenantId, expected),
    env.CONTROL_DB.prepare("DELETE FROM clinic_workspace_role_sessions WHERE clinic_user_id = ? AND EXISTS (SELECT 1 FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND row_version = ? AND updated_at = ?)").bind(clinicUserId, clinicUserId, actor.tenantId, result.rowVersion, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) SELECT ?, ?, ?, 'clinic_user_updated', ?, ?, ? WHERE EXISTS (SELECT 1 FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND row_version = ? AND updated_at = ?)").bind(crypto.randomUUID(), actor.tenantId, actor.firebaseUid, command.requestId, JSON.stringify({ clinicUserId, status: input.status, role: input.role }), timestamp, clinicUserId, actor.tenantId, result.rowVersion, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 200, ? WHERE EXISTS (SELECT 1 FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND row_version = ? AND updated_at = ?)").bind(actor.firebaseUid, scope, command.idempotencyKey, requestFingerprint, JSON.stringify(result), timestamp, clinicUserId, actor.tenantId, result.rowVersion, timestamp),
  ]);
  if (batch[0].meta.changes !== 1) {
    const afterRace = await controlReplay<ClinicUserAccount>(actor, env, scope, command, requestFingerprint);
    if (afterRace) return afterRace;
    throw new AccountManagementError(409, "clinic_user_conflict", "The user changed or cannot be managed here. Reload and try again.");
  }
  return result;
}

export async function changeClinicUserPassword(actor: AccountActor, env: TenantBoundEnv, clinicUserId: string, value: unknown, command: AccountCommand): Promise<{ changed: true }> {
  requireAdmin(actor);
  const nextPassword = password(object(value).password);
  const scope = `clinic.user.password_change.${clinicUserId}`;
  // The password is intentionally excluded so D1 never stores password-derived
  // material. Idempotency remains scoped to this actor, user, and command key.
  const requestFingerprint = await fingerprint({ clinicUserId });
  const replay = await controlReplay<{ changed: true }>(actor, env, scope, command, requestFingerprint);
  if (replay) return replay;
  const row = await env.CONTROL_DB.prepare("SELECT firebase_uid FROM clinic_users WHERE clinic_user_id = ? AND tenant_id = ? AND identity_status = 'linked'").bind(clinicUserId, actor.tenantId).first<{ firebase_uid: string | null }>();
  if (!row) throw new AccountManagementError(404, "clinic_user_not_found", "Clinic user not found.");
  if (!row.firebase_uid) throw new AccountManagementError(409, "clinic_user_conflict", "This login is not linked to Firebase Authentication.");
  try { await setFirebaseUserPassword(env, row.firebase_uid, nextPassword); }
  catch { throw new AccountManagementError(503, "clinic_identity_unavailable", "The password could not be changed right now."); }
  const timestamp = new Date().toISOString();
  const result = { changed: true } as const;
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'clinic_user_password_changed', ?, ?, ?)").bind(crypto.randomUUID(), actor.tenantId, actor.firebaseUid, command.requestId, JSON.stringify({ clinicUserId }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 200, ?)").bind(actor.firebaseUid, scope, command.idempotencyKey, requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}
