import { resolveClinicActor } from "../auth/clinicAuth.service";
import { ClinicAuthorizationError, requireClinicCapability } from "../auth/clinicAccess";
import type { TenantBoundEnv } from "../../shared/env";
import { fail, json } from "../../shared/http";
import {
  changeStaff,
  createStaff,
  findDoctorProfilePreview,
  listStaffClinicalWork,
  listStaff,
  listStaffReferences,
  parseStaffUpdateInput,
  parseStaffWriteInput,
  readStaff,
  StaffDomainError,
} from "./staff.service";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clinicalWorkPeriod(url: URL) {
  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");
  if (!startDate && !endDate) return null;
  if (!startDate || !endDate || !isoDatePattern.test(startDate) || !isoDatePattern.test(endDate) || startDate > endDate) {
    throw new StaffDomainError(422, "invalid_staff_input", "Choose a valid clinical-work date range.");
  }
  return { startDate, endDate };
}

function staffError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof StaffDomainError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "staff_unavailable", "The staff directory is temporarily unavailable. Please try again later.");
}

async function requestBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new StaffDomainError(422, "invalid_staff_input", "A valid JSON staff profile is required.");
  }
}

function command(request: Request) {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) {
    throw new StaffDomainError(422, "invalid_staff_input", "An Idempotency-Key is required.");
  }
  return { idempotencyKey, requestId: crypto.randomUUID() };
}

export async function getStaffList(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.manage");
    return json({ staff: await listStaff(actor) }, request, env);
  } catch (cause) {
    return staffError(request, env, cause);
  }
}

export async function getStaffDoctorProfileMatch(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.manage");
    const email = new URL(request.url).searchParams.get("email")?.trim() ?? "";
    if (!email || email.length > 254 || !emailPattern.test(email)) {
      throw new StaffDomainError(422, "invalid_staff_input", "Enter a valid email address to check for a doctor profile.");
    }
    return json({ profile: await findDoctorProfilePreview(env, email) }, request, env);
  } catch (cause) {
    return staffError(request, env, cause);
  }
}

export async function getStaffReferences(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.reference.read");
    return json({ staff: await listStaffReferences(actor) }, request, env);
  } catch (cause) {
    return staffError(request, env, cause);
  }
}

export async function postStaff(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.manage");
    return json({ staff: await createStaff(actor, env, parseStaffWriteInput(await requestBody(request)), command(request)) }, request, env, 201);
  } catch (cause) {
    return staffError(request, env, cause);
  }
}

export async function getStaff(request: Request, env: TenantBoundEnv, staffId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.manage");
    return json({ staff: await readStaff(actor, staffId) }, request, env);
  } catch (cause) {
    return staffError(request, env, cause);
  }
}

export async function getStaffClinicalWork(request: Request, env: TenantBoundEnv, staffId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.manage");
    return json({ work: await listStaffClinicalWork(actor, staffId, clinicalWorkPeriod(new URL(request.url))) }, request, env);
  } catch (cause) {
    return staffError(request, env, cause);
  }
}

export async function patchStaff(request: Request, env: TenantBoundEnv, staffId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.manage");
    return json({ staff: await changeStaff(actor, env, staffId, parseStaffUpdateInput(await requestBody(request)), command(request)) }, request, env);
  } catch (cause) {
    return staffError(request, env, cause);
  }
}
