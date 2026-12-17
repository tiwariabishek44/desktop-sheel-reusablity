export const productCategories = ["consumable", "instrument", "ppe", "lab_material", "office", "other"] as const;
export const productUnits = ["box", "packet", "piece", "set", "bottle", "tube", "ml", "gram"] as const;

export type ProductCategory = (typeof productCategories)[number];
export type ProductUnit = (typeof productUnits)[number];

export type ClinicProduct = {
  productId: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  note: string | null;
  active: boolean;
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
};

export type ProductUpdateInput = ProductWriteInput & { expectedRowVersion: number };
