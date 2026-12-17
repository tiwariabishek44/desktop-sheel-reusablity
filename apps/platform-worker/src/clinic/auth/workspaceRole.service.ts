import type { TenantBoundEnv } from "../../shared/env";
import type { ClinicActor, ClinicRole } from "./clinicAuth.types";

type WorkspacePinRow = {
  salt: string;
  verifier: string;
  failed_attempts: number;
  locked_until: string | null;
};

export class WorkspaceRoleError extends Error {
  constructor(
    readonly status: 403 | 409 | 422 | 429 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const roleSet = new Set<ClinicRole>(["admin", "doctor", "reception"]);
const ADMIN_WORKSPACE_PIN = "9876";
const PIN_LOCK_ATTEMPTS = 5;
const PIN_LOCK_MINUTES = 15;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new WorkspaceRoleError(422, "invalid_workspace_role", "A valid request body is required.");
  }
  return value as Record<string, unknown>;
}

function parseRole(value: unknown): ClinicRole {
  if (typeof value !== "string" || !roleSet.has(value as ClinicRole)) {
    throw new WorkspaceRoleError(422, "invalid_workspace_role", "Select a valid workspace role.");
  }
  return value as ClinicRole;
}

function parsePin(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) {
    throw new WorkspaceRoleError(422, "invalid_workspace_pin", "Enter the four-digit Admin PIN.");
  }
  return value;
}

function actorMayUseRole(actor: ClinicActor, role: ClinicRole): boolean {
  if (actor.accountRole === "admin") return true;
  return role === "doctor" || role === "reception";
}

function constantTimeEqual(left: string, right: string): boolean {
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

async function readPinLockout(env: TenantBoundEnv, clinicUserId: string): Promise<WorkspacePinRow | null> {
  return env.CONTROL_DB.prepare(
    "SELECT salt, verifier, failed_attempts, locked_until FROM clinic_workspace_pins WHERE clinic_user_id = ? LIMIT 1",
  ).bind(clinicUserId).first<WorkspacePinRow>();
}

async function ensurePinLockout(actor: ClinicActor, env: TenantBoundEnv): Promise<WorkspacePinRow> {
  // The old table's salt/verifier columns are retained for existing staging
  // records, but V1 now uses a fixed PIN. New rows use empty legacy fields;
  // only failed-attempt counters and lock expiry are read or updated.
  if (actor.clinicUserId === "local-development-clinic-user") {
    throw new WorkspaceRoleError(503, "workspace_role_unavailable", "Workspace role switching is unavailable for this local clinic fixture.");
  }
  const timestamp = new Date().toISOString();
  await env.CONTROL_DB.prepare(
    `INSERT OR IGNORE INTO clinic_workspace_pins
       (clinic_user_id, salt, verifier, failed_attempts, locked_until, updated_at)
     SELECT ?, '', '', 0, NULL, ?
     WHERE EXISTS (
       SELECT 1 FROM clinic_users
       WHERE clinic_user_id = ? AND firebase_uid = ? AND tenant_id = ?
         AND role = 'admin' AND status = 'enabled'
     )`,
  ).bind(actor.clinicUserId, timestamp, actor.clinicUserId, actor.firebaseUid, actor.tenantId).run();
  const row = await readPinLockout(env, actor.clinicUserId);
  if (!row) {
    throw new WorkspaceRoleError(503, "workspace_role_unavailable", "Workspace role switching is temporarily unavailable.");
  }
  return row;
}

function enforcePinLock(row: WorkspacePinRow): void {
  if (row.locked_until && Date.parse(row.locked_until) > Date.now()) {
    throw new WorkspaceRoleError(429, "workspace_pin_locked", "Too many incorrect PIN attempts. Try again later.");
  }
}

async function verifyAdminPin(actor: ClinicActor, env: TenantBoundEnv, suppliedPin: unknown): Promise<void> {
  const pin = parsePin(suppliedPin);
  for (let retry = 0; retry < 3; retry += 1) {
    let row = await ensurePinLockout(actor, env);
    if (row.locked_until) {
      const lockExpiry = Date.parse(row.locked_until);
      if (!Number.isFinite(lockExpiry)) {
        throw new WorkspaceRoleError(503, "workspace_role_unavailable", "Workspace role switching is temporarily unavailable.");
      }
      if (lockExpiry <= Date.now()) {
        const reset = await env.CONTROL_DB.prepare(
          "UPDATE clinic_workspace_pins SET failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE clinic_user_id = ? AND failed_attempts = ? AND locked_until = ?",
        ).bind(new Date().toISOString(), actor.clinicUserId, row.failed_attempts, row.locked_until).run();
        if (reset.meta.changes !== 1) continue;
        row = { ...row, failed_attempts: 0, locked_until: null };
      }
    }
    enforcePinLock(row);
    const now = new Date();
    const nowIso = now.toISOString();
    if (constantTimeEqual(pin, ADMIN_WORKSPACE_PIN)) {
      const result = await env.CONTROL_DB.prepare(
        "UPDATE clinic_workspace_pins SET failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE clinic_user_id = ? AND failed_attempts = ?",
      ).bind(nowIso, actor.clinicUserId, row.failed_attempts).run();
      if (result.meta.changes === 1) return;
      continue;
    }

    const nextAttempts = row.failed_attempts + 1;
    const lockUntil = nextAttempts >= PIN_LOCK_ATTEMPTS
      ? new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000).toISOString()
      : null;
    const result = await env.CONTROL_DB.prepare(
      `UPDATE clinic_workspace_pins
       SET failed_attempts = ?, locked_until = ?, updated_at = ?
       WHERE clinic_user_id = ? AND failed_attempts = ?
         AND (locked_until IS NULL OR locked_until <= ?)`,
    ).bind(nextAttempts, lockUntil, nowIso, actor.clinicUserId, row.failed_attempts, nowIso).run();
    if (result.meta.changes === 1) {
      if (lockUntil) throw new WorkspaceRoleError(429, "workspace_pin_locked", "Too many incorrect PIN attempts. Try again later.");
      throw new WorkspaceRoleError(403, "invalid_workspace_pin", "The Admin PIN is incorrect.");
    }
  }
  throw new WorkspaceRoleError(429, "workspace_pin_locked", "Too many PIN attempts are being made. Try again later.");
}

async function recordWorkspaceRole(
  actor: ClinicActor,
  env: TenantBoundEnv,
  role: ClinicRole,
): Promise<void> {
  const timestamp = new Date().toISOString();
  const requestId = crypto.randomUUID();
  const auditId = crypto.randomUUID();
  const batch = await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare(
      `INSERT INTO clinic_workspace_role_sessions
       (firebase_uid, auth_time, clinic_user_id, tenant_id, account_role, workspace_role, updated_at)
       SELECT ?, ?, ?, ?, ?, ?, ?
       WHERE EXISTS (
         SELECT 1 FROM clinic_users
         WHERE clinic_user_id = ? AND firebase_uid = ? AND tenant_id = ?
           AND role = ? AND status = 'enabled'
       )
       ON CONFLICT(firebase_uid, auth_time) DO UPDATE SET
         clinic_user_id = excluded.clinic_user_id,
         tenant_id = excluded.tenant_id,
         account_role = excluded.account_role,
         workspace_role = excluded.workspace_role,
         updated_at = excluded.updated_at
       WHERE clinic_workspace_role_sessions.clinic_user_id = excluded.clinic_user_id
         AND clinic_workspace_role_sessions.account_role = excluded.account_role
         AND clinic_workspace_role_sessions.workspace_role = ?`,
    ).bind(actor.firebaseUid, actor.authTime, actor.clinicUserId, actor.tenantId, actor.accountRole, role, timestamp,
      actor.clinicUserId, actor.firebaseUid, actor.tenantId, actor.accountRole, actor.role),
    env.CONTROL_DB.prepare(
      `INSERT INTO platform_audit_events
       (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at)
       SELECT ?, ?, ?, 'clinic_workspace_role_changed', ?, ?, ?
       WHERE EXISTS (
         SELECT 1 FROM clinic_workspace_role_sessions
         WHERE firebase_uid = ? AND auth_time = ? AND clinic_user_id = ?
           AND account_role = ? AND workspace_role = ? AND updated_at = ?
       )`,
    ).bind(auditId, actor.tenantId, actor.firebaseUid, requestId,
      JSON.stringify({ clinicUserId: actor.clinicUserId, fromRole: actor.role, toRole: role }), timestamp,
      actor.firebaseUid, actor.authTime, actor.clinicUserId, actor.accountRole, role, timestamp),
  ]);
  if (batch[0].meta.changes !== 1) {
    throw new WorkspaceRoleError(409, "workspace_role_conflict", "Your clinic account changed. Refresh your session and try again.");
  }
}

export async function switchWorkspaceRole(actor: ClinicActor, env: TenantBoundEnv, value: unknown): Promise<{ role: ClinicRole }> {
  const input = record(value);
  const role = parseRole(input.role);
  if (!actorMayUseRole(actor, role)) {
    throw new WorkspaceRoleError(403, "clinic_access_denied", "This workspace role is not available for your clinic account.");
  }
  if (role === actor.role) return { role };

  if (role === "admin") {
    if (actor.accountRole !== "admin") {
      throw new WorkspaceRoleError(403, "clinic_access_denied", "The Admin workspace is available only to the clinic Admin account.");
    }
    await verifyAdminPin(actor, env, input.pin);
  } else if (actor.accountRole === "admin" && actor.role === "admin") {
    // Create per-admin lockout state as part of leaving Admin. No PIN setup is
    // needed in V1; the fixed PIN is checked when this account returns.
    await ensurePinLockout(actor, env);
  }

  await recordWorkspaceRole(actor, env, role);
  return { role };
}
