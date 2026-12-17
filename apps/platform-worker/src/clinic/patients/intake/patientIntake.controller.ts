import type { TenantBoundEnv } from "../../../shared/env";
import { corsHeaders, fail, json } from "../../../shared/http";
import { ClinicAuthorizationError, requireClinicCapability } from "../../auth/clinicAccess";
import { resolveClinicActor } from "../../auth/clinicAuth.service";
import { ClinicBrandingError, readClinicBrandingLogoForTenant } from "../../branding/clinicBranding.service";
import { PatientCareError, parsePatientIntakeInput, registerPatient } from "../internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../internal/patientCareHttp";
import {
  ensureClinicPublicPatientIntakeLink,
  getPatientIntake,
  insertPublicPatientIntake,
  listPendingPatientIntakes,
  patientIntakeSchemaVersion,
  readPatientIntake,
  resolvePublicPatientIntakeClinic,
  type PublicIntakeSubmission,
} from "./patientIntake.repository";

const publicKeyPattern = /^[a-f0-9]{64}$/;
const submissionIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const intakeIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const maxPublicBodyBytes = 12_000;

type PublicPatientIntakeInput = Omit<PublicIntakeSubmission, "submissionId" | "fingerprint">;

function record(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PatientCareError(422, "invalid_patient_input", message);
  return value as Record<string, unknown>;
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

async function boundedJson(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxPublicBodyBytes) {
    throw new PatientCareError(422, "invalid_patient_input", "The intake submission is too large.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new PatientCareError(422, "invalid_patient_input", "A valid intake submission is required.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxPublicBodyBytes) {
      await reader.cancel();
      throw new PatientCareError(422, "invalid_patient_input", "The intake submission is too large.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes)); }
  catch { throw new PatientCareError(422, "invalid_patient_input", "A valid JSON intake submission is required."); }
}

function publicKey(value: unknown): string {
  if (typeof value !== "string" || !publicKeyPattern.test(value)) {
    throw new PatientCareError(422, "invalid_patient_input", "This clinic intake link is invalid.");
  }
  return value;
}

function optionalPublicText(value: unknown, field: string, maximum: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > maximum) {
    throw new PatientCareError(422, "invalid_patient_input", `${field} is invalid.`);
  }
  return value.trim() || null;
}

function parsePublicPatient(value: unknown): PublicPatientIntakeInput {
  const input = record(value, "Patient information is required.");
  const keys = ["fullName", "ageYears", "sex", "phone", "address", "emergencyContactName", "emergencyContactRelation", "emergencyContactPhone"];
  if (!hasOnlyKeys(input, keys)) throw new PatientCareError(422, "invalid_patient_input", "The patient form contains an unsupported field.");
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  if (!fullName || fullName.length > 160) throw new PatientCareError(422, "invalid_patient_input", "Enter the patient's full name.");
  if (typeof input.ageYears !== "number" || !Number.isInteger(input.ageYears) || input.ageYears < 0 || input.ageYears > 130) {
    throw new PatientCareError(422, "invalid_patient_input", "Enter an age from 0 to 130.");
  }
  const sex = input.sex === undefined || input.sex === null || input.sex === "" ? "male" : input.sex;
  if (sex !== "male" && sex !== "female" && sex !== "other" && sex !== "not_recorded") {
    throw new PatientCareError(422, "invalid_patient_input", "Choose a valid sex option.");
  }
  return {
    fullName,
    ageYears: input.ageYears,
    sex,
    phone: optionalPublicText(input.phone, "Phone number", 40),
    address: optionalPublicText(input.address, "Address", 500),
    emergencyContactName: optionalPublicText(input.emergencyContactName, "Emergency contact name", 160),
    emergencyContactRelation: optionalPublicText(input.emergencyContactRelation, "Emergency contact relation", 80),
    emergencyContactPhone: optionalPublicText(input.emergencyContactPhone, "Emergency contact phone", 40),
  };
}

async function requestFingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function publicClinic(request: Request, env: TenantBoundEnv, key: string) {
  const clinic = await resolvePublicPatientIntakeClinic(env, key);
  if (!clinic) throw new PatientCareError(404, "patient_not_found", "This clinic intake link is unavailable.");
  return clinic;
}

async function publicClinicLogo(request: Request, env: TenantBoundEnv, clinic: Awaited<ReturnType<typeof publicClinic>>): Promise<Response> {
  const noLogo = () => new Response(null, { status: 204, headers: { "cache-control": "no-store", ...corsHeaders(request, env) } });
  let logo: Awaited<ReturnType<typeof readClinicBrandingLogoForTenant>>;
  try {
    logo = await readClinicBrandingLogoForTenant(clinic.tenantId, clinic.clinicDatabase, env);
  } catch (cause) {
    if (cause instanceof ClinicBrandingError) return noLogo();
    throw cause;
  }
  if (logo.size > 2_000_000) return noLogo();

  return new Response(logo.body, {
    headers: {
      "cache-control": "public, max-age=3600",
      "content-type": logo.mimeType,
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
      "cross-origin-resource-policy": "cross-origin",
      etag: logo.etag,
      ...corsHeaders(request, env),
    },
  });
}

export async function publicPatientIntakeRoute(request: Request, env: TenantBoundEnv): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const contextRoute = pathname === "/v1/public/patient-intakes/context";
  const clinicLogoRoute = pathname === "/v1/public/patient-intakes/clinic-logo";
  const submitRoute = pathname === "/v1/public/patient-intakes";
  if (!contextRoute && !clinicLogoRoute && !submitRoute) return null;
  if (request.method !== "POST") return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  try {
    const body = record(await boundedJson(request), "A valid intake submission is required.");
    if (contextRoute || clinicLogoRoute) {
      if (!hasOnlyKeys(body, ["publicKey"])) throw new PatientCareError(422, "invalid_patient_input", "This clinic intake link is invalid.");
      const clinic = await publicClinic(request, env, publicKey(body.publicKey));
      if (clinicLogoRoute) return publicClinicLogo(request, env, clinic);
      return json({ clinic: { displayName: clinic.clinicName } }, request, env);
    }
    if (!hasOnlyKeys(body, ["publicKey", "submissionId", "patient"])) {
      throw new PatientCareError(422, "invalid_patient_input", "The intake submission contains an unsupported field.");
    }
    const clinic = await publicClinic(request, env, publicKey(body.publicKey));
    if (typeof body.submissionId !== "string" || !submissionIdPattern.test(body.submissionId)) {
      throw new PatientCareError(422, "invalid_patient_input", "The intake submission could not be identified. Refresh the form and try again.");
    }
    const patient = parsePublicPatient(body.patient);
    const fingerprint = await requestFingerprint(patient);
    const intake = await insertPublicPatientIntake(
      clinic.clinicDatabase,
      { ...patient, submissionId: body.submissionId, fingerprint },
      crypto.randomUUID(),
      new Date().toISOString(),
    );
    if (!intake) throw new PatientCareError(409, "patient_conflict", "This form submission was already used with different details.");
    return json({ intake: { patientIntakeId: intake.patientIntakeId, status: intake.status } }, request, env, 201);
  } catch (cause) {
    return intakeRouteError(request, env, cause);
  }
}

async function ensureCurrentClinicSchema(actor: PatientActor): Promise<void> {
  try {
    const schema = await actor.clinicDatabase.prepare(
      "SELECT 1 AS ready FROM clinic_schema_meta WHERE schema_version = ? LIMIT 1",
    ).bind(patientIntakeSchemaVersion).first<{ ready: number }>();
    if (schema) return;
  } catch { /* Report the same safe readiness error if this is a pre-feature schema. */ }
  throw new PatientCareError(503, "patient_unavailable", "The clinic intake workflow is not available yet.");
}

export async function clinicPatientIntakeLinkRoute(request: Request, env: TenantBoundEnv): Promise<Response | null> {
  if (new URL(request.url).pathname !== "/v1/clinic/patient-intake-link") return null;
  if (request.method !== "POST") return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "patient_record.access");
    await ensureCurrentClinicSchema(actor);
    const link = await ensureClinicPublicPatientIntakeLink(actor, env, new Date().toISOString());
    return json({ link }, request, env);
  } catch (cause) {
    return intakeRouteError(request, env, cause);
  }
}

export async function patientIntakeReviewRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const listRoute = pathname === "/v1/patient-intakes/pending";
  const detailMatch = pathname.match(/^\/v1\/patient-intakes\/pending\/([0-9a-f-]{36})$/i);
  const approveMatch = pathname.match(/^\/v1\/patient-intakes\/pending\/([0-9a-f-]{36})\/approve$/i);
  if (!listRoute && !detailMatch && !approveMatch) return null;
  requireClinicCapability(actor, "patient_record.access");
  await ensureCurrentClinicSchema(actor);
  if (listRoute && request.method === "GET") {
    return json({ pendingIntakes: await listPendingPatientIntakes(actor) }, request, env);
  }
  const patientIntakeId = approveMatch?.[1] ?? detailMatch?.[1];
  if (!patientIntakeId || !intakeIdPattern.test(patientIntakeId)) {
    return fail(request, env, 404, "patient_not_found", "Pending patient intake not found.");
  }
  if (detailMatch && request.method === "GET") {
    const intake = await getPatientIntake(actor, patientIntakeId);
    if (!intake || intake.status !== "pending") return fail(request, env, 404, "patient_not_found", "Pending patient intake not found.");
    return json({ intake }, request, env);
  }
  if (approveMatch && request.method === "POST") {
    const input = parsePatientIntakeInput(await patientBody(request));
    const patient = await runPatientCommand(
      actor,
      "clinic.patient_intake.approve",
      patientCommandKey(request),
      { patientIntakeId, input },
      async (safety) => {
        const pending = await readPatientIntake(actor, patientIntakeId);
        if (!pending || pending.status !== "pending") {
          throw new PatientCareError(409, "patient_conflict", "This pending intake has already been reviewed.");
        }
        try {
          return await registerPatient(actor, input, safety, patientIntakeId);
        } catch (cause) {
          const after = await readPatientIntake(actor, patientIntakeId);
          if (after && after.status !== "pending") {
            throw new PatientCareError(409, "patient_conflict", "This pending intake has already been reviewed.");
          }
          throw cause;
        }
      },
    );
    return json({ patient }, request, env, 201);
  }
  return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
}

function intakeRouteError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof PatientCareError) return fail(request, env, cause.status, cause.code, cause.message);
  console.error("patient_intake_unexpected_error", {
    path: new URL(request.url).pathname,
    name: cause instanceof Error ? cause.name : "UnknownError",
  });
  return fail(request, env, 503, "patient_unavailable", "Patient intake is temporarily unavailable. Please try again later.");
}
