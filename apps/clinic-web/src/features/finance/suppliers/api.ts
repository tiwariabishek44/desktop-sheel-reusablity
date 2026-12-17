import type { ClinicLabSupplierStatement, ClinicSupplier, ClinicSupplierStatement, SupplierUpdateInput, SupplierWriteInput } from "@/features/finance/suppliers/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const suppliersApi = {
  listSuppliers: async (idToken: string, scope?: "lab"): Promise<ClinicSupplier[]> => {
    const result = await clinicRequest<{ suppliers: ClinicSupplier[] }>(`/v1/clinic/suppliers${scope === "lab" ? "?scope=lab" : ""}`, idToken);
    return result.suppliers;
  },
  createSupplier: async (idToken: string, input: SupplierWriteInput): Promise<ClinicSupplier> => {
    const result = await clinicRequest<{ supplier: ClinicSupplier }>("/v1/clinic/suppliers", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.supplier;
  },
  updateSupplier: async (idToken: string, supplierId: string, input: SupplierUpdateInput): Promise<ClinicSupplier> => {
    const result = await clinicRequest<{ supplier: ClinicSupplier }>(`/v1/clinic/suppliers/${supplierId}`, idToken, {
      method: "PATCH",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.supplier;
  },
  supplierStatement: async (idToken: string, supplierId: string): Promise<ClinicSupplierStatement> => {
    const result = await clinicRequest<{ statement: ClinicSupplierStatement }>(`/v1/clinic/suppliers/${supplierId}/statement`, idToken);
    return result.statement;
  },
  labSupplierStatement: async (idToken: string, supplierId: string): Promise<ClinicLabSupplierStatement> => {
    const result = await clinicRequest<{ statement: ClinicLabSupplierStatement }>(`/v1/clinic/suppliers/${supplierId}/statement?scope=lab`, idToken);
    return result.statement;
  }
};
