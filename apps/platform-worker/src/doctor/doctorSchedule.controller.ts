import type { TenantBoundEnv } from "../shared/env";
import { fail, json } from "../shared/http";
import { DoctorAuthorizationError, resolveDoctorUid } from "./doctorAuth";
import { DoctorProfileError } from "./doctor.service";
import { DoctorScheduleError, listDoctorClinics, readDoctorSchedule } from "./doctorSchedule.service";

function error(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof DoctorAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof DoctorProfileError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof DoctorScheduleError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 503, "doctor_schedule_unavailable", "The doctor schedule is temporarily unavailable. Try again shortly.");
}

export async function doctorClinicsRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const identity = await resolveDoctorUid(request, env);
    const clinics = await listDoctorClinics(env, identity.firebaseUid);
    return json({ clinics }, request, env);
  } catch (cause) {
    return error(request, env, cause);
  }
}

export async function doctorScheduleRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const identity = await resolveDoctorUid(request, env);
    const url = new URL(request.url);
    const schedule = await readDoctorSchedule(env, identity.firebaseUid, {
      linkId: url.searchParams.get("linkId"),
      startDate: url.searchParams.get("startDate"),
      endDate: url.searchParams.get("endDate"),
      today: url.searchParams.get("today"),
    });
    return json({ schedule }, request, env);
  } catch (cause) {
    return error(request, env, cause);
  }
}
