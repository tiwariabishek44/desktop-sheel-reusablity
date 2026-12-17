import type { TreatmentProgressRow } from "@/features/patients/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const treatmentProgressApi = {
  treatmentProgress: async (idToken: string): Promise<TreatmentProgressRow[]> => {
    const result = await clinicRequest<{ patients: TreatmentProgressRow[] }>("/v1/treatment-progress", idToken);
    return result.patients;
  }
};
