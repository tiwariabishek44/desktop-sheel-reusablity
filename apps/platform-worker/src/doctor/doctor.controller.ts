import type { TenantBoundEnv } from "../shared/env";
import { fail, json } from "../shared/http";
import { DoctorAuthorizationError, resolveDoctorUid } from "./doctorAuth";
import { DoctorProfileError, parseDoctorProfileInput, parseDoctorProfileUpdateInput, readDoctorProfile, registerDoctorProfile, updateDoctorProfile } from "./doctor.service";
export { DoctorAuthorizationError } from "./doctorAuth";

function doctorError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof DoctorAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof DoctorProfileError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "doctor_profile_unavailable", "Doctor profile service is temporarily unavailable. Please try again.");
}

async function body(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Enter your profile details and try again.");
  }
}

export async function doctorProfileRoute(request: Request, env: TenantBoundEnv): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  if (pathname !== "/v1/doctor/profile") return null;
  try {
    if (request.method === "POST") {
      const identity = await resolveDoctorUid(request, env);
      const input = parseDoctorProfileInput(await body(request), identity.email);
      const profile = await registerDoctorProfile(env, identity.firebaseUid, input);
      return json({ profile }, request, env, 201);
    }
    if (request.method === "GET") {
      const identity = await resolveDoctorUid(request, env);
      const profile = await readDoctorProfile(env, identity.firebaseUid);
      return json({ profile }, request, env);
    }
    if (request.method === "PATCH") {
      const identity = await resolveDoctorUid(request, env);
      const input = parseDoctorProfileUpdateInput(await body(request));
      const profile = await updateDoctorProfile(env, identity.firebaseUid, input);
      return json({ profile }, request, env);
    }
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  } catch (cause) {
    return doctorError(request, env, cause);
  }
}
