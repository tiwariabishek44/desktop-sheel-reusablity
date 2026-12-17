import type { ClinicActor } from "../../auth/clinicAuth.types";

export const productCategories = ["consumable", "instrument", "ppe", "lab_material", "office", "other"] as const;
export const productUnits = ["box", "packet", "piece", "set", "bottle", "tube", "ml", "gram"] as const;

export type ProductCategory = (typeof productCategories)[number];
export type ProductUnit = (typeof productUnits)[number];

export type ProductRow = {
  product_id: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  note: string | null;
  active: 0 | 1;
  sell_to_patients: 0 | 1;
  default_selling_price: number | null;
  created_at: string;
  updated_at: string;
  row_version: number;
};

export type ClinicProduct = {
  productId: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  note: string | null;
  active: boolean;
  sellToPatients: boolean;
  defaultSellingPrice: number | null;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
};

export type ProductWriteInput = {
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  note: string | null;
  active: boolean;
  sellToPatients: boolean;
  defaultSellingPrice: number | null;
};

export type ProductUpdateInput = Omit<ProductWriteInput, "sellToPatients" | "defaultSellingPrice">
  & Partial<Pick<ProductWriteInput, "sellToPatients" | "defaultSellingPrice">>
  & { expectedRowVersion: number };

export type ProductActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;

export type ProductCommand = {
  idempotencyKey: string;
  requestId: string;
};

export type ProductCommandReceiptRow = {
  request_fingerprint: string;
  response_json: string;
  status_code: number;
};
