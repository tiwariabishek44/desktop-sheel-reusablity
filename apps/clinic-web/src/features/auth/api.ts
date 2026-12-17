import type { ClinicRole, ClinicSession } from "@/shell/session/types";
import { clinicBlobObjectUrl, clinicRequest } from "@/shared/api/httpClient";

export const sessionApi = {
  session: async (idToken: string): Promise<ClinicSession> => {
    const result = await clinicRequest<{ session: ClinicSession }>("/v1/me", idToken);
    return result.session;
  },
  switchWorkspaceRole: async (idToken: string, role: ClinicRole, pin?: string): Promise<void> => {
    await clinicRequest<{ workspace: { role: ClinicRole } }>("/v1/clinic/workspace-role", idToken, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role, ...(pin ? { pin } : {}) }),
    });
  },
  brandingLogo: async (idToken: string): Promise<string> => clinicBlobObjectUrl(
    "/v1/clinic/branding/logo/view",
    idToken,
    "clinic_logo_unavailable",
    "The clinic logo could not be opened.",
  ),
};
