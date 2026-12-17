import type { ClinicActor } from "../../auth/clinicAuth.types";

export const moneyAccountTypes = ["cash", "bank", "wallet"] as const;
export type MoneyAccountType = (typeof moneyAccountTypes)[number];
export type MoneyAccountStatus = "active" | "inactive";

export type MoneyAccountRow = {
  clinic_money_account_id: string;
  name: string;
  account_type: MoneyAccountType;
  opening_balance: number;
  opening_date: string;
  status: MoneyAccountStatus;
  row_version: number;
  created_by_clinic_user_id: string;
  created_at: string;
  updated_by_clinic_user_id: string;
  updated_at: string;
};

export type ClinicMoneyAccount = {
  moneyAccountId: string;
  name: string;
  accountType: MoneyAccountType;
  openingBalance: number;
  openingDate: string;
  currentBalance: number;
  status: MoneyAccountStatus;
  rowVersion: number;
  createdAt: string;
  updatedAt: string;
};

export type ActiveMoneyAccount = Pick<ClinicMoneyAccount, "moneyAccountId" | "name" | "accountType" | "openingDate">;

export type MoneyAccountWriteInput = {
  name: string;
  accountType: MoneyAccountType;
  openingBalance: number;
  openingDate: string;
};

export type MoneyAccountPatchInput = {
  name: string;
  status: MoneyAccountStatus;
  expectedRowVersion: number;
};

export type MoneyTransferWriteInput = {
  fromMoneyAccountId: string;
  toMoneyAccountId: string;
  amount: number;
  transferDate: string;
  reference: string | null;
  note: string | null;
};

export type MoneyTransfer = MoneyTransferWriteInput & {
  moneyTransferId: string;
  status: "recorded" | "voided";
  recordedByClinicUserId: string;
  recordedAt: string;
  voidedAt: string | null;
  voidReason: string | null;
};

export type MoneyMovement = {
  movementId: string;
  effectiveDate: string;
  recordedAt: string;
  movementType: "opening_balance" | "patient_receipt" | "operating_expense" | "salary_payout" | "supplier_payment" | "transfer_in" | "transfer_out";
  direction: "in" | "out";
  amount: number;
  description: string;
  sourceType: "money_account" | "patient_payment" | "operating_expense" | "salary_payout" | "supplier_payment" | "money_transfer";
  sourceId: string;
  reference: string | null;
  recordedByClinicUserId: string;
  balanceAfter: number;
};

export type MoneyMovementRow = {
  account_id: string;
  movement_id: string;
  effective_date: string;
  recorded_at: string;
  movement_type: Exclude<MoneyMovement["movementType"], "opening_balance">;
  direction: "in" | "out";
  amount: number;
  description: string;
  source_type: Exclude<MoneyMovement["sourceType"], "money_account">;
  source_id: string;
  reference: string | null;
  recorded_by_clinic_user_id: string;
};

export type MoneyAccountActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type MoneyAccountCommand = { idempotencyKey: string; requestId: string };
export type MoneyAccountReceiptRow = { request_fingerprint: string; response_json: string; status_code: number };
