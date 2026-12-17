import type { TenantBoundEnv } from "../shared/env";
import { fail, json } from "../shared/http";
import { DoctorAuthorizationError, resolveDoctorUid } from "./doctorAuth";
import { DoctorProfileError } from "./doctor.service";
import { DoctorMobileError, readDoctorCase, readDoctorCases, readDoctorEarnings, readDoctorPatient, readDoctorPatients } from "./doctorMobile.service";

function error(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof DoctorAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof DoctorProfileError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof DoctorMobileError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 503, "doctor_mobile_unavailable", "Doctor mobile data is temporarily unavailable. Try again shortly.");
}

function requireGet(request: Request, env: TenantBoundEnv): Response | null {
  return request.method === "GET"
    ? null
    : fail(request, env, 405, "method_not_allowed", "Method not allowed.");
}

export async function doctorMobileRoute(request: Request, env: TenantBoundEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const caseDetail = /^\/v1\/doctor\/cases\/([^/]+)$/.exec(path);
  const patientDetail = /^\/v1\/doctor\/patients\/([^/]+)$/.exec(path);
  const isCases = path === "/v1/doctor/cases" || caseDetail !== null;
  const isPatients = path === "/v1/doctor/patients" || patientDetail !== null;
  const isEarnings = path === "/v1/doctor/earnings";
  if (!isCases && !isPatients && !isEarnings) return null;
  const methodError = requireGet(request, env);
  if (methodError) return methodError;
  try {
    const identity = await resolveDoctorUid(request, env);
    if (caseDetail) {
      const result = await readDoctorCase(env, identity.firebaseUid, url.searchParams.get("linkId"), caseDetail[1]);
      return json(result, request, env);
    }
    if (path === "/v1/doctor/cases") {
      const result = await readDoctorCases(env, identity.firebaseUid, {
        linkId: url.searchParams.get("linkId"),
        cursor: url.searchParams.get("cursor"),
        limit: url.searchParams.get("limit"),
        status: url.searchParams.get("status"),
      });
      return json(result, request, env);
    }
    if (patientDetail) {
      const result = await readDoctorPatient(env, identity.firebaseUid, url.searchParams.get("linkId"), patientDetail[1]);
      return json(result, request, env);
    }
    if (path === "/v1/doctor/patients") {
      const result = await readDoctorPatients(env, identity.firebaseUid, {
        linkId: url.searchParams.get("linkId"),
        cursor: url.searchParams.get("cursor"),
        limit: url.searchParams.get("limit"),
        query: url.searchParams.get("q"),
      });
      return json(result, request, env);
    }
    const result = await readDoctorEarnings(env, identity.firebaseUid, {
      linkId: url.searchParams.get("linkId"),
      payPeriod: url.searchParams.get("payPeriod"),
    });
    return json(result, request, env);
  } catch (cause) {
    return error(request, env, cause);
  }
}
