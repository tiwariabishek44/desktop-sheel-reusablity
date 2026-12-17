import type { ClinicProduct, ProductUpdateInput, ProductWriteInput } from "@/features/finance/products/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const productsApi = {
  listProducts: async (idToken: string): Promise<ClinicProduct[]> => {
    const result = await clinicRequest<{ products: ClinicProduct[] }>("/v1/clinic/products", idToken);
    return result.products;
  },
  createProduct: async (idToken: string, input: ProductWriteInput): Promise<ClinicProduct> => {
    const result = await clinicRequest<{ product: ClinicProduct }>("/v1/clinic/products", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.product;
  },
  updateProduct: async (idToken: string, productId: string, input: ProductUpdateInput): Promise<ClinicProduct> => {
    const result = await clinicRequest<{ product: ClinicProduct }>(`/v1/clinic/products/${productId}`, idToken, {
      method: "PATCH",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.product;
  }
};
