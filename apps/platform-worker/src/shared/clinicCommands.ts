type ClinicCommandActor = {
  clinicDatabase: Pick<D1Database, "prepare" | "batch">;
  clinicUserId: string;
};

export class ClinicCommandError extends Error {
  constructor(readonly status: 409 | 422, readonly code: "idempotency_conflict" | "invalid_request", message: string) { super(message); }
}

export function idempotencyKey(request: Request): string {
  const key = request.headers.get("idempotency-key")?.trim();
  if (!key || key.length > 128) throw new ClinicCommandError(422, "invalid_request", "An Idempotency-Key is required.");
  return key;
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function idempotentClinicCommand<T>(
  actor: ClinicCommandActor,
  scope: string,
  key: string,
  payload: unknown,
  execute: () => Promise<T>,
): Promise<T> {
  const requestFingerprint = await fingerprint(payload);
  const existing = await actor.clinicDatabase.prepare(
    "SELECT request_fingerprint, response_json FROM clinic_command_receipts WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?",
  ).bind(actor.clinicUserId, scope, key).first<{ request_fingerprint: string; response_json: string }>();
  if (existing) {
    if (existing.request_fingerprint !== requestFingerprint) throw new ClinicCommandError(409, "idempotency_conflict", "This Idempotency-Key was already used with a different request.");
    return JSON.parse(existing.response_json) as T;
  }
  const response = await execute();
  try {
    await actor.clinicDatabase.prepare(
      "INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 200, ?)",
    ).bind(actor.clinicUserId, scope, key, requestFingerprint, JSON.stringify(response), new Date().toISOString()).run();
  } catch (cause) {
    const afterRace = await actor.clinicDatabase.prepare(
      "SELECT request_fingerprint, response_json FROM clinic_command_receipts WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?",
    ).bind(actor.clinicUserId, scope, key).first<{ request_fingerprint: string; response_json: string }>();
    if (afterRace?.request_fingerprint === requestFingerprint) return JSON.parse(afterRace.response_json) as T;
    if (afterRace) throw new ClinicCommandError(409, "idempotency_conflict", "This Idempotency-Key was already used with a different request.");
    throw cause;
  }
  return response;
}

export async function recordClinicAudit(
  actor: ClinicCommandActor,
  action: string,
  recordType: string,
  recordId: string,
  safeMetadata: Record<string, unknown>,
): Promise<void> {
  await actor.clinicDatabase.prepare(
    "INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(crypto.randomUUID(), actor.clinicUserId, action, recordType, recordId, crypto.randomUUID(), JSON.stringify(safeMetadata), new Date().toISOString()).run();
}
