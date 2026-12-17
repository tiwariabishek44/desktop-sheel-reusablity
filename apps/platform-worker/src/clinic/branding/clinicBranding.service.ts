import type { TenantBoundEnv } from "../../shared/env";
import type { ClinicActor } from "../auth/clinicAuth.types";

type BrandingProfileRow = {
  branding_logo_object_key: string | null;
};

const allowedLogoMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

export class ClinicBrandingError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function readClinicBrandingLogoForTenant(
  tenantId: string,
  clinicDatabase: Pick<D1Database, "prepare">,
  env: TenantBoundEnv,
) {
  const profile = await clinicDatabase.prepare(
    "SELECT branding_logo_object_key FROM clinic_profile WHERE id = 1",
  ).first<BrandingProfileRow>();
  const objectKey = profile?.branding_logo_object_key;

  if (!objectKey) {
    throw new ClinicBrandingError(404, "clinic_logo_unavailable", "This clinic does not have a logo yet.");
  }

  const expectedPrefix = `tenants/${tenantId}/branding/logo/`;
  if (!objectKey.startsWith(expectedPrefix)) {
    throw new ClinicBrandingError(409, "clinic_logo_invalid", "The clinic logo configuration is invalid.");
  }

  const object = await env.PRIVATE_BUCKET.get(objectKey);
  const mimeType = object?.httpMetadata?.contentType;
  if (!object || !mimeType || !allowedLogoMimeTypes.has(mimeType)) {
    throw new ClinicBrandingError(404, "clinic_logo_unavailable", "The clinic logo is currently unavailable.");
  }
  if (object.customMetadata?.tenantId && object.customMetadata.tenantId !== tenantId) {
    throw new ClinicBrandingError(409, "clinic_logo_invalid", "The clinic logo configuration is invalid.");
  }

  return { body: object.body, etag: object.httpEtag, mimeType, size: object.size };
}

export async function readClinicBrandingLogo(actor: ClinicActor, env: TenantBoundEnv) {
  return readClinicBrandingLogoForTenant(actor.tenantId, actor.clinicDatabase, env);
}
