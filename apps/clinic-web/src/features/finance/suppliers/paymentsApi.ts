import type { ClinicSupplierPayment, SupplierPaymentWriteInput } from "@/features/finance/suppliers/paymentTypes";
import { clinicRequest } from "@/shared/api/httpClient";

export const supplierPaymentsApi = {
  listSupplierPayments: async (idToken: string): Promise<ClinicSupplierPayment[]> => {
    const result = await clinicRequest<{ supplierPayments: ClinicSupplierPayment[] }>("/v1/clinic/supplier-payments", idToken);
    return result.supplierPayments;
  },
  createSupplierPayment: async (idToken: string, input: SupplierPaymentWriteInput): Promise<ClinicSupplierPayment> => {
    const result = await clinicRequest<{ supplierPayment: ClinicSupplierPayment }>("/v1/clinic/supplier-payments", idToken, {
      method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(input),
    });
    return result.supplierPayment;
  },
  voidSupplierPayment: async (idToken: string, supplierPaymentId: string, reason: string): Promise<ClinicSupplierPayment> => {
    const result = await clinicRequest<{ supplierPayment: ClinicSupplierPayment }>(`/v1/clinic/supplier-payments/${supplierPaymentId}/void`, idToken, {
      method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify({ reason }),
    });
    return result.supplierPayment;
  },
  correctSupplierPayment: async (idToken: string, supplierPaymentId: string, replacement: SupplierPaymentWriteInput, reason: string): Promise<ClinicSupplierPayment> => {
    const result = await clinicRequest<{ supplierPayment: ClinicSupplierPayment }>(`/v1/clinic/supplier-payments/${supplierPaymentId}/correct`, idToken, {
      method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify({ replacement, reason }),
    });
    return result.supplierPayment;
  }
};
