export type PatientPaymentMethod = "cash" | "esewa" | "khalti" | "card" | "bank_transfer" | "cheque";

export interface PatientPaymentsReport {
  received: Array<{
    patientLedgerEntryId: string;
    patientId: string;
    patientNumber: string;
    patientName: string;
    paymentDate: string;
    recordedAt: string;
    amount: number;
    discountAmount: number;
    status: "recorded" | "corrected" | "voided";
    rowVersion: number;
    editable: boolean;
    paymentMethod: PatientPaymentMethod | null;
    receiptNumber: string | null;
    moneyAccountId: string | null;
    note: string | null;
  }>;
  outstanding: Array<{
    patientId: string;
    patientNumber: string;
    patientName: string;
    planTitle: string;
    currentDueAmount: number;
  }>;
}

export type PatientPaymentPatient = PatientPaymentsReport["outstanding"][number];

export interface PatientLedgerEntry {
  patientLedgerEntryId: string;
  entryDate: string;
  recordedAt: string;
  entryType: "charge" | "payment" | "correction" | "reversal";
  status: "recorded" | "corrected" | "voided";
  amount: number;
  discountAmount: number;
  paymentMethod: PatientPaymentMethod | null;
  moneyAccountId: string | null;
  receiptNumber: string | null;
  forLabel: string | null;
  note?: string | null;
  reversesEntryId: string | null;
  supersedesEntryId: string | null;
  correctionReason: string | null;
  rowVersion: number;
  runningBalance: number;
  productSale?: PatientProductSaleDetails | null;
}

export interface PatientPaymentCorrectionHistoryEntry {
  action: "corrected" | "voided";
  oldAmount: number;
  newAmount: number;
  oldDiscountAmount: number;
  newDiscountAmount: number;
  oldPaymentMethod: PatientPaymentMethod;
  newPaymentMethod: PatientPaymentMethod;
  oldEntryDate: string;
  newEntryDate: string;
  oldStatus: "recorded" | "corrected";
  newStatus: "corrected" | "voided";
  reason: string;
  changedAt: string;
  rowVersion: number;
}

export interface PatientSaleProduct {
  productId: string;
  name: string;
  unit: string;
  defaultSellingPrice: number;
}

export interface PatientProductSaleLine {
  patientProductSaleLineId: string;
  productId: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface PatientProductSaleDetails {
  patientProductSaleId: string;
  saleDate: string;
  totalAmount: number;
  lines: PatientProductSaleLine[];
}

export interface PatientProductSaleCorrectionInput {
  patientId: string;
  expectedRowVersion: number;
  expectedLedgerRowVersion: number;
  reason: string;
  saleDate: string;
  lines: Array<{ patientProductSaleLineId: string | null; productId: string | null; unit: string; quantity: number; unitPrice: number }> | null;
  note: string | null;
}

export interface PatientPaymentCorrectionInput {
  expectedRowVersion: number;
  reason: string;
  paymentDate: string;
  amount: number;
  discountAmount: number;
  paymentMethod: PatientPaymentMethod;
  moneyAccountId: string | null;
  note: string | null;
  voidPayment: boolean;
}

export interface PatientProductSaleReportRow extends PatientProductSaleDetails {
  patientId: string;
  patientNumber: string;
  patientName: string;
  recordedAt: string;
  patientLedgerEntryId: string;
  rowVersion: number;
  ledgerRowVersion: number;
  note: string | null;
}

export interface PatientSalePatient {
  patientId: string;
  patientNumber: string;
  fullName: string;
  phone: string | null;
}

export interface PatientLedger {
  summary: {
    totalBilled: number;
    totalCollected: number;
    totalDiscount: number;
    outstandingDue: number;
  };
  entries: PatientLedgerEntry[];
  nextCursor: string | null;
}

export interface PatientPaymentInput {
  patientId: string;
  paymentDate: string;
  amount: number;
  discountAmount: number;
  paymentMethod: PatientPaymentMethod;
  moneyAccountId: string | null;
  note?: string | null;
}

export interface PatientPaymentReceipt {
  patientLedgerEntryId: string;
  receiptNumber: string;
  amount: number;
  discountAmount: number;
  currentDueAmount: number;
}

export interface PatientPaymentResponse {
  payment: PatientPaymentReceipt;
}

export interface PatientProductSaleInput {
  patientId: string;
  saleDate: string;
  lines: Array<{ productId: string; unit: string; quantity: number; unitPrice: number }>;
  note?: string | null;
}

export interface PatientProductSaleResponse {
  sale: {
    patientProductSaleId: string;
    patientLedgerEntryId: string;
    totalAmount: number;
    currentDueAmount: number;
  };
}

export interface PatientLedgerMutationResult {
  patientLedgerEntryId: string;
  amount: number;
  status: "corrected" | "voided";
  currentDueAmount: number;
}
