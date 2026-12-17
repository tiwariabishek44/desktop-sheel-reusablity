import { dentalOsRoute } from "./dental-os/router";
import { doctorRoute } from "./doctor/router";
import { clinicRoute } from "./clinic/router";
import { platformRoute } from "./platform/router";
import { publicPatientIntakeRoute } from "./clinic/patients/intake/patientIntake.controller";
import type { TenantBoundEnv } from "./shared/env";
import { fail, json } from "./shared/http";

export async function routeRequest(request: Request, env: TenantBoundEnv): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method === "GET" && pathname === "/health") {
    return json({ service: "sajilo-dental-platform-api", environment: env.APP_ENV, status: "ok" }, request, env);
  }
  const publicPatientIntakeResponse = await publicPatientIntakeRoute(request, env);
  if (publicPatientIntakeResponse) return publicPatientIntakeResponse;
  const dentalOsResponse = await dentalOsRoute(request, env);
  if (dentalOsResponse) return dentalOsResponse;
  const doctorResponse = await doctorRoute(request, env);
  if (doctorResponse) return doctorResponse;
  const clinicResponse = await clinicRoute(request, env);
  if (clinicResponse) return clinicResponse;
  if (pathname.startsWith("/v1/platform/")) return platformRoute(request, env);
  return fail(request, env, 404, "not_found", "Route not found.");
}
