export const supplierPaymentMethods = ["cash", "eSewa", "Khalti", "card", "bank_transfer", "cheque"] as const;

export type SupplierPaymentMethod = (typeof supplierPaymentMethods)[number];
export const supplierPaymentScopes = ["general", "lab"] as const;
export type SupplierPaymentScope = (typeof supplierPaymentScopes)[number];

export type SupplierPaymentWriteInput = {
  supplierId: string;
  paymentDate: string;
  amount: number;
  paymentMethod: SupplierPaymentMethod;
  paymentReference: string | null;
  purchaseId: string | null;
  paymentScope?: SupplierPaymentScope;
  note: string | null;
};

export type ClinicSupplierPayment = {
  supplierPaymentId: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  paymentDate: string;
  amount: number;
  paymentMethod: SupplierPaymentMethod;
  paymentReference: string | null;
  purchaseId: string | null;
  paymentScope: SupplierPaymentScope;
  note: string | null;
  status: "recorded" | "voided";
  recordedAt: string;
  voidedAt: string | null;
  voidReason: string | null;
};
