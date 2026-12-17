import type { ClinicActor } from "../../auth/clinicAuth.types";

export const supplierPaymentMethods = ["cash", "eSewa", "Khalti", "card", "bank_transfer", "cheque"] as const;
export type SupplierPaymentMethod = (typeof supplierPaymentMethods)[number];
export const supplierPaymentScopes = ["general", "lab"] as const;
export type SupplierPaymentScope = (typeof supplierPaymentScopes)[number];
export type SupplierPaymentWriteInput = { supplierId: string; paymentDate: string; amount: number; paymentMethod: SupplierPaymentMethod; moneyAccountId: string; paymentReference: string | null; purchaseId: string | null; paymentScope: SupplierPaymentScope; note: string | null };
export type SupplierPaymentVoidInput = { reason: string };
export type SupplierPaymentCorrectionInput = { replacement: SupplierPaymentWriteInput; reason: string };
export type SupplierPaymentRow = { supplier_payment_id: string; supplier_id: string; supplier_name: string; branch_id: string; payment_date: string; amount: number; payment_method: SupplierPaymentMethod; money_account_id: string | null; payment_reference: string | null; purchase_id: string | null; payment_scope: SupplierPaymentScope; note: string | null; status: "recorded" | "voided"; recorded_at: string; voided_at: string | null; void_reason: string | null };
export type ClinicSupplierPayment = { supplierPaymentId: string; supplierId: string; supplierName: string; branchId: string; paymentDate: string; amount: number; paymentMethod: SupplierPaymentMethod; moneyAccountId: string | null; paymentReference: string | null; purchaseId: string | null; paymentScope: SupplierPaymentScope; note: string | null; status: "recorded" | "voided"; recordedAt: string; voidedAt: string | null; voidReason: string | null };
export type SupplierPaymentActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type SupplierPaymentCommand = { idempotencyKey: string; requestId: string };
export type SupplierPaymentReceipt = { request_fingerprint: string; response_json: string; status_code: number };
