import { ClinicError, type ClinicClient, type ClinicCommand } from "@/sdk/client";
import { moneyAccountTypes, type ActiveMoneyAccount, type ClinicMoneyAccount, type MoneyAccountPatchInput, type MoneyAccountStatement, type MoneyAccountWriteInput, type MoneyTransfer, type MoneyTransferWriteInput } from "./types";

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const types = new Set<string>(moneyAccountTypes);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const nullableString = (value: unknown): value is string | null => value === null || typeof value === "string";
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !datePattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

function validAccount(value: unknown): value is ClinicMoneyAccount {
  return record(value) && typeof value.moneyAccountId === "string" && idPattern.test(value.moneyAccountId)
    && typeof value.name === "string" && value.name.length > 0
    && typeof value.accountType === "string" && types.has(value.accountType)
    && typeof value.openingBalance === "number" && Number.isFinite(value.openingBalance) && value.openingBalance >= 0
    && validDate(value.openingDate)
    && typeof value.currentBalance === "number" && Number.isFinite(value.currentBalance)
    && (value.status === "active" || value.status === "inactive")
    && Number.isInteger(value.rowVersion) && Number(value.rowVersion) > 0
    && typeof value.createdAt === "string" && typeof value.updatedAt === "string";
}

function validActiveAccount(value: unknown): value is ActiveMoneyAccount {
  return record(value) && typeof value.moneyAccountId === "string" && idPattern.test(value.moneyAccountId)
    && typeof value.name === "string" && value.name.length > 0
    && typeof value.accountType === "string" && types.has(value.accountType)
    && validDate(value.openingDate);
}

function validMovement(value: unknown): boolean {
  return record(value) && typeof value.movementId === "string" && value.movementId.length > 0
    && validDate(value.effectiveDate) && typeof value.recordedAt === "string"
    && ["opening_balance", "patient_receipt", "operating_expense", "salary_payout", "supplier_payment", "transfer_in", "transfer_out"].includes(String(value.movementType))
    && (value.direction === "in" || value.direction === "out")
    && typeof value.amount === "number" && Number.isFinite(value.amount) && value.amount >= 0
    && typeof value.description === "string" && typeof value.sourceType === "string"
    && typeof value.sourceId === "string" && nullableString(value.reference)
    && typeof value.recordedByClinicUserId === "string"
    && typeof value.balanceAfter === "number" && Number.isFinite(value.balanceAfter);
}

function validStatement(value: unknown): value is { statement: MoneyAccountStatement } {
  return record(value) && record(value.statement) && validAccount(value.statement.account)
    && Array.isArray(value.statement.movements) && value.statement.movements.every(validMovement);
}

function validAccountList(value: unknown): value is { moneyAccounts: ClinicMoneyAccount[] } {
  return record(value) && Array.isArray(value.moneyAccounts) && value.moneyAccounts.every(validAccount);
}

function validActiveAccountList(value: unknown): value is { moneyAccounts: ActiveMoneyAccount[] } {
  return record(value) && Array.isArray(value.moneyAccounts) && value.moneyAccounts.every(validActiveAccount);
}

function validAccountWrite(value: unknown): value is { moneyAccount: ClinicMoneyAccount } {
  return record(value) && validAccount(value.moneyAccount);
}

function validTransfer(value: unknown): value is { moneyTransfer: MoneyTransfer } {
  if (!record(value) || !record(value.moneyTransfer)) return false;
  const transfer = value.moneyTransfer;
  return typeof transfer.moneyTransferId === "string" && idPattern.test(transfer.moneyTransferId)
    && typeof transfer.fromMoneyAccountId === "string" && idPattern.test(transfer.fromMoneyAccountId)
    && typeof transfer.toMoneyAccountId === "string" && idPattern.test(transfer.toMoneyAccountId)
    && typeof transfer.amount === "number" && Number.isFinite(transfer.amount) && transfer.amount > 0
    && validDate(transfer.transferDate) && nullableString(transfer.reference) && nullableString(transfer.note)
    && (transfer.status === "recorded" || transfer.status === "voided")
    && typeof transfer.recordedByClinicUserId === "string" && typeof transfer.recordedAt === "string"
    && nullableString(transfer.voidedAt) && nullableString(transfer.voidReason);
}

export class MoneyAccountsApi {
  constructor(private readonly client: ClinicClient) {}

  async list(signal?: AbortSignal): Promise<ClinicMoneyAccount[]> {
    const response: unknown = await this.client.read("/v1/clinic/money-accounts", signal);
    if (!validAccountList(response)) throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid money account list.");
    return response.moneyAccounts;
  }

  async active(signal?: AbortSignal): Promise<ActiveMoneyAccount[]> {
    const response: unknown = await this.client.read("/v1/clinic/money-accounts/active", signal);
    if (!validActiveAccountList(response)) throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid active money account list.");
    return response.moneyAccounts;
  }

  async statement(id: string, signal?: AbortSignal): Promise<MoneyAccountStatement> {
    if (!idPattern.test(id)) throw new ClinicError("INVALID_REQUEST", "The money account identifier is invalid.");
    const response: unknown = await this.client.read(`/v1/clinic/money-accounts/${id}/statement`, signal);
    if (!validStatement(response)) throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid money account statement.");
    return response.statement;
  }

  create(input: MoneyAccountWriteInput): ClinicCommand<{ moneyAccount: ClinicMoneyAccount }> {
    return this.client.command("POST", "/v1/clinic/money-accounts", input, validAccountWrite);
  }

  update(id: string, input: MoneyAccountPatchInput): ClinicCommand<{ moneyAccount: ClinicMoneyAccount }> {
    if (!idPattern.test(id)) throw new ClinicError("INVALID_REQUEST", "The money account identifier is invalid.");
    return this.client.command("PATCH", `/v1/clinic/money-accounts/${id}`, input, validAccountWrite);
  }

  transfer(input: MoneyTransferWriteInput): ClinicCommand<{ moneyTransfer: MoneyTransfer }> {
    return this.client.command("POST", "/v1/clinic/money-transfers", input, validTransfer);
  }

  voidTransfer(id: string, reason: string): ClinicCommand<{ moneyTransfer: MoneyTransfer }> {
    if (!idPattern.test(id)) throw new ClinicError("INVALID_REQUEST", "The money transfer identifier is invalid.");
    return this.client.command("POST", `/v1/clinic/money-transfers/${id}/void`, { reason }, validTransfer);
  }
}
