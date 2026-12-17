import { describe, expect, it, vi } from "vitest";
import { ClinicBrandingError, readClinicBrandingLogo } from "../../src/clinic/branding/clinicBranding.service";

const tenantId = "11111111-1111-4111-8111-111111111111";
const objectKey = `tenants/${tenantId}/branding/logo/logo-id/original`;

function actor(key: string | null = objectKey) {
  return {
    firebaseUid: "firebase-user",
    clinicUserId: "clinic-user",
    displayName: "Clinic owner",
    role: "admin",
    tenantId,
    clinicDatabase: {
      prepare: vi.fn(() => ({ first: vi.fn().mockResolvedValue({ branding_logo_object_key: key }) })),
      batch: vi.fn(),
    },
  } as never;
}

function logoObject(metadataTenantId = tenantId) {
  return {
    body: new ReadableStream(),
    httpEtag: '"logo-etag"',
    httpMetadata: { contentType: "image/png" },
    customMetadata: { tenantId: metadataTenantId },
  };
}

describe("clinic branding logo", () => {
  it("returns the signed-in tenant's provisioned private logo", async () => {
    const get = vi.fn().mockResolvedValue(logoObject());

    await expect(readClinicBrandingLogo(actor(), { PRIVATE_BUCKET: { get } } as never)).resolves.toMatchObject({
      etag: '"logo-etag"',
      mimeType: "image/png",
    });
    expect(get).toHaveBeenCalledWith(objectKey);
  });

  it("uses a safe not-found result when the clinic has no provisioned logo", async () => {
    const promise = readClinicBrandingLogo(actor(null), { PRIVATE_BUCKET: { get: vi.fn() } } as never);

    await expect(promise).rejects.toMatchObject<Partial<ClinicBrandingError>>({
      status: 404,
      code: "clinic_logo_unavailable",
    });
  });

  it("rejects an object key outside the signed-in tenant prefix before reading R2", async () => {
    const get = vi.fn();
    const promise = readClinicBrandingLogo(
      actor("tenants/another-tenant/branding/logo/logo-id/original"),
      { PRIVATE_BUCKET: { get } } as never,
    );

    await expect(promise).rejects.toMatchObject<Partial<ClinicBrandingError>>({
      status: 409,
      code: "clinic_logo_invalid",
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("rejects R2 metadata that belongs to a different tenant", async () => {
    const get = vi.fn().mockResolvedValue(logoObject("another-tenant"));
    const promise = readClinicBrandingLogo(actor(), { PRIVATE_BUCKET: { get } } as never);

    await expect(promise).rejects.toMatchObject<Partial<ClinicBrandingError>>({
      status: 409,
      code: "clinic_logo_invalid",
    });
  });
});
