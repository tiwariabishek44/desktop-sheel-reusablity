import type { TenantBoundEnv } from "../../shared/env";
import { fail, json } from "../../shared/http";
import { ClinicAuthorizationError, clinicSession } from "./clinicAuth.service";

export async function getClinicSession(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    return json({ session: await clinicSession(request, env) }, request, env);
  } catch (cause) {
    if (cause instanceof ClinicAuthorizationError) {
      return fail(request, env, cause.status, cause.code, cause.message);
    }
    return fail(request, env, 500, "clinic_unavailable", "The clinic workspace could not be opened. Please try again later.");
  }
}
