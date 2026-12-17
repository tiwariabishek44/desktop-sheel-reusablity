import type { TenantBoundEnv } from "../shared/env";
import { doctorProfileRoute } from "./doctor.controller";
import { doctorClinicsRoute, doctorScheduleRoute } from "./doctorSchedule.controller";
import { doctorMobileRoute } from "./doctorMobile.controller";
import { fail } from "../shared/http";

export async function doctorRoute(request: Request, env: TenantBoundEnv): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  if (pathname === "/v1/doctor/profile") return doctorProfileRoute(request, env);
  if (pathname === "/v1/doctor/clinics") {
    if (request.method === "GET") return doctorClinicsRoute(request, env);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (pathname === "/v1/doctor/schedule") {
    if (request.method === "GET") return doctorScheduleRoute(request, env);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const mobileResponse = await doctorMobileRoute(request, env);
  if (mobileResponse) return mobileResponse;
  if (!pathname.startsWith("/v1/doctor/")) return null;
  return fail(request, env, 404, "not_found", "Route not found.");
}
