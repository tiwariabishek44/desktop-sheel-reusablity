import type { TenantBoundEnv } from "../../../shared/env";
import { fail } from "../../../shared/http";
import { ClinicAuthorizationError } from "../../auth/clinicAccess";
import type { resolveClinicActor } from "../../auth/clinicAuth.service";
import { PatientCareError } from "./patientCare.service";

export type PatientActor = Awaited<ReturnType<typeof resolveClinicActor>>;

export async function patientBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new PatientCareError(422, "invalid_patient_input", "A valid JSON patient intake is required.");
  }
}

export function patientCommandKey(request: Request): string {
  const key = request.headers.get("idempotency-key")?.trim();
  if (!key || key.length > 128) {
    throw new PatientCareError(422, "invalid_patient_input", "An Idempotency-Key is required.");
  }
  return key;
}

export function patientRouteError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof PatientCareError) return fail(request, env, cause.status, cause.code, cause.message);
  console.error("patient_care_unexpected_error", {
    path: new URL(request.url).pathname,
    name: cause instanceof Error ? cause.name : "UnknownError",
    message: cause instanceof Error ? cause.message : String(cause),
  });
  return fail(request, env, 500, "patient_unavailable", "Patient care is temporarily unavailable. Please try again later.");
}

export async function runPatientCommand<T>(
  actor: PatientActor,
  scope: string,
  idempotencyKey: string,
  input: unknown,
  execute: (safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string }) => Promise<T>,
): Promise<T> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input)));
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const existing = await actor.clinicDatabase.prepare(
    "SELECT request_fingerprint, response_json FROM clinic_command_receipts WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?",
  ).bind(actor.clinicUserId, scope, idempotencyKey).first<{ request_fingerprint: string; response_json: string }>();
  if (existing) {
    if (existing.request_fingerprint !== fingerprint) {
      throw new PatientCareError(409, "patient_conflict", "This Idempotency-Key was already used with different patient details.");
    }
    return JSON.parse(existing.response_json) as T;
  }

  const requestId = crypto.randomUUID();
  try {
    return await execute({ commandScope: scope, idempotencyKey, requestFingerprint: fingerprint, requestId });
  } catch (cause) {
    const afterRace = await actor.clinicDatabase.prepare(
      "SELECT request_fingerprint, response_json FROM clinic_command_receipts WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?",
    ).bind(actor.clinicUserId, scope, idempotencyKey).first<{ request_fingerprint: string; response_json: string }>();
    if (afterRace?.request_fingerprint === fingerprint) return JSON.parse(afterRace.response_json) as T;
    if (afterRace) {
      throw new PatientCareError(409, "patient_conflict", "This Idempotency-Key was already used with different patient details.");
    }
    throw cause;
  }
}
