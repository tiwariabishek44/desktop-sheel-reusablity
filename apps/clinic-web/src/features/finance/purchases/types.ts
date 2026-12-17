export const purchaseTypes = ["product", "lab_service"] as const;

export type PurchaseType = (typeof purchaseTypes)[number];

export type ClinicPurchaseLine = {
  purchaseLineId: string;
  productId: string | null;
  itemName: string;
  quantity: number;
  unit: string | null;
  rate: number;
  amount: number;
  note: string | null;
};

export type ClinicPurchase = {
  purchaseId: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  purchaseDate: string;
  invoiceNumber: string | null;
  purchaseType: PurchaseType;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  note: string | null;
  status: "recorded" | "voided";
  recordedAt: string;
  correctsPurchaseId: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  lines: ClinicPurchaseLine[];
};

export type PurchaseLineWriteInput = {
  productId: string | null;
  itemName: string;
  quantity: number;
  unit: string | null;
  rate: number;
  note: string | null;
};

export type PurchaseWriteInput = {
  supplierId: string;
  purchaseDate: string;
  invoiceNumber: string | null;
  purchaseType: PurchaseType;
  lines: PurchaseLineWriteInput[];
  discountAmount: number;
  note: string | null;
};
