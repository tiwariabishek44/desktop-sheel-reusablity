import type { ClinicActor } from "../../auth/clinicAuth.types";

export const purchaseTypes = ["product", "lab_service"] as const;
export type PurchaseType = (typeof purchaseTypes)[number];
export type PurchaseStatus = "recorded" | "voided";

export type PurchaseLineInput = {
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
  lines: PurchaseLineInput[];
  discountAmount: number;
  note: string | null;
};

export type PurchaseVoidInput = { reason: string };
export type PurchaseCorrectionInput = { replacement: PurchaseWriteInput; reason: string };

export type PurchaseRow = {
  purchase_id: string;
  supplier_id: string;
  supplier_name: string;
  branch_id: string;
  purchase_date: string;
  invoice_number: string | null;
  purchase_type: PurchaseType;
  subtotal_amount: number;
  discount_amount: number;
  total_amount: number;
  note: string | null;
  status: PurchaseStatus;
  recorded_at: string;
  corrects_purchase_id: string | null;
  voided_at: string | null;
  void_reason: string | null;
};

export type PurchaseLineRow = {
  purchase_line_id: string;
  purchase_id: string;
  product_id: string | null;
  item_name_snapshot: string;
  quantity: number;
  unit: string | null;
  rate: number;
  amount: number;
  note: string | null;
};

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
  status: PurchaseStatus;
  recordedAt: string;
  correctsPurchaseId: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  lines: ClinicPurchaseLine[];
};

export type PurchaseActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type PurchaseCommand = { idempotencyKey: string; requestId: string };
export type PurchaseCommandReceiptRow = { request_fingerprint: string; response_json: string; status_code: number };
