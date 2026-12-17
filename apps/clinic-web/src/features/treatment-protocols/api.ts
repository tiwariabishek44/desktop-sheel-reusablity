import type { TreatmentProtocol, TreatmentProtocolInput } from "@/shell/session/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const treatmentProtocolsApi = {
  treatmentProtocols: async (idToken: string): Promise<TreatmentProtocol[]> => {
    const result = await clinicRequest<{ treatmentProtocols: TreatmentProtocol[] }>("/v1/treatment-protocols", idToken);
    return result.treatmentProtocols;
  },
  createTreatmentProtocol: async (idToken: string, input: TreatmentProtocolInput): Promise<TreatmentProtocol> => {
    const result = await clinicRequest<{ treatmentProtocol: TreatmentProtocol }>("/v1/treatment-protocols", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.treatmentProtocol;
  },
  updateTreatmentProtocol: async (idToken: string, protocolId: string, input: TreatmentProtocolInput & { rowVersion: number }): Promise<TreatmentProtocol> => {
    const result = await clinicRequest<{ treatmentProtocol: TreatmentProtocol }>(`/v1/treatment-protocols/${protocolId}`, idToken, {
      method: "PUT",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.treatmentProtocol;
  }
};
