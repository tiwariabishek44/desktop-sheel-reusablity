import type { ClinicActor } from "../../auth/clinicAuth.types";

export const operatingExpenseCategories = ["rent", "utilities", "marketing", "maintenance", "equipment", "taxes_fees", "other"] as const;
export const operatingExpensePaymentMethods = ["cash", "eSewa", "Khalti", "card", "bank_transfer", "cheque"] as const;

export type OperatingExpenseCategory = (typeof operatingExpenseCategories)[number];
export type OperatingExpensePaymentMethod = (typeof operatingExpensePaymentMethods)[number];
export type OperatingExpenseStatus = "recorded" | "voided";

export type OperatingExpenseRow = {
  operating_expense_id: string;
  branch_id: string;
  expense_date: string;
  category: OperatingExpenseCategory;
  amount: number;
  payee: string | null;
  payment_method: OperatingExpensePaymentMethod;
  payment_reference: string | null;
  money_account_id: string | null;
  note: string | null;
  status: OperatingExpenseStatus;
  voided_at: string | null;
  voided_by_clinic_user_id: string | null;
  void_reason: string | null;
  created_at: string;
};

export type ClinicOperatingExpense = {
  operatingExpenseId: string;
  branchId: string;
  expenseDate: string;
  category: OperatingExpenseCategory;
  amount: number;
  payee: string | null;
  paymentMethod: OperatingExpensePaymentMethod;
  paymentReference: string | null;
  moneyAccountId: string | null;
  note: string | null;
  status: OperatingExpenseStatus;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
};

export type OperatingExpenseWriteInput = {
  expenseDate: string;
  category: OperatingExpenseCategory;
  amount: number;
  payee: string | null;
  paymentMethod: OperatingExpensePaymentMethod;
  paymentReference: string | null;
  moneyAccountId: string;
  note: string | null;
};

export type OperatingExpenseVoidInput = { reason: string };
export type OperatingExpenseCorrectionInput = { replacement: OperatingExpenseWriteInput; reason: string };
export type OperatingExpenseActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type OperatingExpenseCommand = { idempotencyKey: string; requestId: string };
export type OperatingExpenseCommandReceiptRow = { request_fingerprint: string; response_json: string; status_code: number };
