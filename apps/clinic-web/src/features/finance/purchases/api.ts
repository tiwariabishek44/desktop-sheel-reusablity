import type { ClinicPurchase, PurchaseWriteInput } from "@/features/finance/purchases/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const purchasesApi = {
  listPurchases: async (idToken: string): Promise<ClinicPurchase[]> => {
    const result = await clinicRequest<{ purchases: ClinicPurchase[] }>("/v1/clinic/purchases", idToken);
    return result.purchases;
  },
  createPurchase: async (idToken: string, input: PurchaseWriteInput): Promise<ClinicPurchase> => {
    const result = await clinicRequest<{ purchase: ClinicPurchase }>("/v1/clinic/purchases", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.purchase;
  },
  voidPurchase: async (idToken: string, purchaseId: string, reason: string): Promise<ClinicPurchase> => {
    const result = await clinicRequest<{ purchase: ClinicPurchase }>(`/v1/clinic/purchases/${purchaseId}/void`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ reason }),
    });
    return result.purchase;
  },
  correctPurchase: async (idToken: string, purchaseId: string, replacement: PurchaseWriteInput, reason: string): Promise<ClinicPurchase> => {
    const result = await clinicRequest<{ purchase: ClinicPurchase }>(`/v1/clinic/purchases/${purchaseId}/correct`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ replacement, reason }),
    });
    return result.purchase;
  }
};
