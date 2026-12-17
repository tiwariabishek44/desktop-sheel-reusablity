export const moneyAccountTypes = ["cash", "bank", "wallet"] as const;
export type MoneyAccountType = (typeof moneyAccountTypes)[number];
export type MoneyAccountStatus = "active" | "inactive";

export interface ClinicMoneyAccount {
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
}

export type ActiveMoneyAccount = Pick<ClinicMoneyAccount, "moneyAccountId" | "name" | "accountType" | "openingDate">;

export interface MoneyMovement {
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
}

export interface MoneyAccountStatement {
  account: ClinicMoneyAccount;
  movements: MoneyMovement[];
}

export interface MoneyAccountWriteInput {
  name: string;
  accountType: MoneyAccountType;
  openingBalance: number;
  openingDate: string;
}

export interface MoneyAccountPatchInput {
  name: string;
  status: MoneyAccountStatus;
  expectedRowVersion: number;
}

export interface MoneyTransferWriteInput {
  fromMoneyAccountId: string;
  toMoneyAccountId: string;
  amount: number;
  transferDate: string;
  reference: string | null;
  note: string | null;
}

export interface MoneyTransfer extends MoneyTransferWriteInput {
  moneyTransferId: string;
  status: "recorded" | "voided";
  recordedByClinicUserId: string;
  recordedAt: string;
  voidedAt: string | null;
  voidReason: string | null;
}
