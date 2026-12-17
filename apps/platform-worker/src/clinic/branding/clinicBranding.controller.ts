import type { TenantBoundEnv } from "../../shared/env";
import { corsHeaders, fail } from "../../shared/http";
import { ClinicAuthorizationError, resolveClinicActor } from "../auth/clinicAuth.service";
import { ClinicBrandingError, readClinicBrandingLogo } from "./clinicBranding.service";

export async function getClinicBrandingLogo(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    const logo = await readClinicBrandingLogo(actor, env);
    return new Response(logo.body, {
      headers: {
        "cache-control": "private, no-store",
        "content-type": logo.mimeType,
        etag: logo.etag,
        ...corsHeaders(request, env),
      },
    });
  } catch (cause) {
    if (cause instanceof ClinicAuthorizationError) {
      return fail(request, env, cause.status, cause.code, cause.message);
    }
    if (cause instanceof ClinicBrandingError) {
      return fail(request, env, cause.status, cause.code, cause.message);
    }
    return fail(request, env, 500, "clinic_logo_unavailable", "The clinic logo is currently unavailable.");
  }
}
