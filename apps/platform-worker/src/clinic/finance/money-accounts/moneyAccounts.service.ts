import { normalizeMoney, roundMoney } from "../../shared/decimal";
import { clinicTodayISO } from "../../shared/date";
import * as repository from "./moneyAccounts.repository";
import { moneyAccountTypes, type ActiveMoneyAccount, type ClinicMoneyAccount, type MoneyAccountActor, type MoneyAccountCommand, type MoneyAccountPatchInput, type MoneyAccountRow, type MoneyAccountWriteInput, type MoneyMovement, type MoneyMovementRow, type MoneyTransfer, type MoneyTransferWriteInput } from "./moneyAccounts.types";

export class MoneyAccountError extends Error {
  constructor(readonly status: 404 | 409 | 422, readonly code: "money_account_not_found" | "money_account_conflict" | "invalid_money_account_input", message: string) { super(message); }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const today = clinicTodayISO;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new MoneyAccountError(422, "invalid_money_account_input", "A valid money account request is required.");
  return value as Record<string, unknown>;
}

function validDate(value: unknown, name: string): string {
  if (typeof value !== "string" || !isoDate.test(value)) throw new MoneyAccountError(422, "invalid_money_account_input", `${name} must be a valid YYYY-MM-DD date.`);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new MoneyAccountError(422, "invalid_money_account_input", `${name} must be a valid YYYY-MM-DD date.`);
  return value;
}

function optionalText(input: Record<string, unknown>, key: string, maximum: number): string | null {
  const value = input[key];
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum) throw new MoneyAccountError(422, "invalid_money_account_input", `${key} is invalid.`);
  return value.trim();
}

export function parseMoneyAccountWriteInput(value: unknown): MoneyAccountWriteInput {
  const input = object(value);
  const name = optionalText(input, "name", 100);
  if (!name) throw new MoneyAccountError(422, "invalid_money_account_input", "name is required.");
  if (typeof input.accountType !== "string" || !(moneyAccountTypes as readonly string[]).includes(input.accountType)) throw new MoneyAccountError(422, "invalid_money_account_input", "accountType must be cash, bank, or wallet.");
  const openingBalance = normalizeMoney(input.openingBalance);
  if (openingBalance === null || openingBalance < 0 || openingBalance > 100_000_000) throw new MoneyAccountError(422, "invalid_money_account_input", "openingBalance must be a non-negative NPR amount with at most two decimal places.");
  const openingDate = validDate(input.openingDate, "openingDate");
  if (openingDate > today()) throw new MoneyAccountError(422, "invalid_money_account_input", "openingDate cannot be in the future.");
  return { name, accountType: input.accountType as MoneyAccountWriteInput["accountType"], openingBalance, openingDate };
}

export function parseMoneyAccountPatchInput(value: unknown): MoneyAccountPatchInput {
  const input = object(value);
  const name = optionalText(input, "name", 100);
  if (!name) throw new MoneyAccountError(422, "invalid_money_account_input", "name is required.");
  if (input.status !== "active" && input.status !== "inactive") throw new MoneyAccountError(422, "invalid_money_account_input", "status must be active or inactive.");
  if (!Number.isSafeInteger(input.expectedRowVersion) || Number(input.expectedRowVersion) < 1) throw new MoneyAccountError(422, "invalid_money_account_input", "expectedRowVersion is invalid.");
  return { name, status: input.status, expectedRowVersion: Number(input.expectedRowVersion) };
}

export function parseMoneyTransferWriteInput(value: unknown): MoneyTransferWriteInput {
  const input = object(value);
  const fromMoneyAccountId = optionalText(input, "fromMoneyAccountId", 36);
  const toMoneyAccountId = optionalText(input, "toMoneyAccountId", 36);
  if (!fromMoneyAccountId || !uuid.test(fromMoneyAccountId) || !toMoneyAccountId || !uuid.test(toMoneyAccountId)) throw new MoneyAccountError(422, "invalid_money_account_input", "Choose valid source and destination accounts.");
  if (fromMoneyAccountId === toMoneyAccountId) throw new MoneyAccountError(422, "invalid_money_account_input", "A transfer must use two different accounts.");
  const amount = normalizeMoney(input.amount);
  if (amount === null || amount <= 0 || amount > 100_000_000) throw new MoneyAccountError(422, "invalid_money_account_input", "amount must be a positive NPR amount with at most two decimal places.");
  const transferDate = validDate(input.transferDate, "transferDate");
  if (transferDate > today()) throw new MoneyAccountError(422, "invalid_money_account_input", "transferDate cannot be in the future.");
  return { fromMoneyAccountId, toMoneyAccountId, amount, transferDate,
    reference: optionalText(input, "reference", 160), note: optionalText(input, "note", 1_000) };
}

function parseVoid(value: unknown): string {
  const reason = optionalText(object(value), "reason", 500);
  if (!reason) throw new MoneyAccountError(422, "invalid_money_account_input", "A reason is required to void a transfer.");
  return reason;
}

function mapAccount(row: MoneyAccountRow, currentBalance: number): ClinicMoneyAccount {
  return {
    moneyAccountId: row.clinic_money_account_id,
    name: row.name,
    accountType: row.account_type,
    openingBalance: roundMoney(row.opening_balance),
    openingDate: row.opening_date,
    currentBalance: roundMoney(currentBalance),
    status: row.status,
    rowVersion: row.row_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const commandHash = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, "0")).join("");

async function replay<T>(actor: MoneyAccountActor, scope: string, command: MoneyAccountCommand, fingerprint: string, key: string): Promise<T | "conflict" | null> {
  const receipt = await repository.findReceipt(actor, scope, command.idempotencyKey);
  if (!receipt) return null;
  if (receipt.request_fingerprint !== fingerprint) return "conflict";
  try {
    const value = JSON.parse(receipt.response_json) as Record<string, T>;
    if (!value[key] || receipt.status_code < 200 || receipt.status_code > 299) throw new Error("invalid_money_account_receipt");
    return value[key];
  } catch { throw new Error("invalid_money_account_receipt"); }
}

function conflict(message = "This request key was already used with different details.") {
  return new MoneyAccountError(409, "money_account_conflict", message);
}

async function currentBalances(actor: MoneyAccountActor, rows: MoneyAccountRow[]): Promise<Map<string, number>> {
  const movements = await repository.listMovementRows(actor);
  const balances = new Map(rows.map(row => [row.clinic_money_account_id, row.opening_balance]));
  for (const movement of movements) {
    const row = rows.find(candidate => candidate.clinic_money_account_id === movement.account_id);
    if (!row || movement.effective_date < row.opening_date) continue;
    balances.set(row.clinic_money_account_id, (balances.get(row.clinic_money_account_id) ?? 0)
      + (movement.direction === "in" ? movement.amount : -movement.amount));
  }
  return balances;
}

export async function listMoneyAccounts(actor: MoneyAccountActor): Promise<ClinicMoneyAccount[]> {
  const rows = await repository.listAccountRows(actor);
  const balances = await currentBalances(actor, rows);
  return rows.map(row => mapAccount(row, balances.get(row.clinic_money_account_id) ?? row.opening_balance));
}

export async function listActiveMoneyAccounts(actor: MoneyAccountActor): Promise<ActiveMoneyAccount[]> {
  return (await repository.listAccountRows(actor, true)).map(row => ({
    moneyAccountId: row.clinic_money_account_id,
    name: row.name,
    accountType: row.account_type,
    openingDate: row.opening_date,
  }));
}

export async function findActiveMoneyAccount(actor: MoneyAccountActor, id: string): Promise<{ openingDate: string } | null> {
  return actor.clinicDatabase.prepare(
    `SELECT opening_date AS openingDate FROM clinic_money_accounts
       WHERE clinic_money_account_id = ? AND status = 'active'`,
  ).bind(id).first<{ openingDate: string }>();
}

export async function assertActiveMoneyAccount(actor: MoneyAccountActor, id: string | null, date: string): Promise<void> {
  if (!id || !uuid.test(id)) throw new MoneyAccountError(422, "invalid_money_account_input", "Choose an active clinic money account for this payment.");
  const account = await findActiveMoneyAccount(actor, id);
  if (!account) throw new MoneyAccountError(422, "invalid_money_account_input", "Choose an active clinic money account for this payment.");
  if (date < account.openingDate) throw new MoneyAccountError(422, "invalid_money_account_input", "The payment date cannot be earlier than the account opening date.");
}

export async function createMoneyAccount(actor: MoneyAccountActor, input: MoneyAccountWriteInput, command: MoneyAccountCommand): Promise<ClinicMoneyAccount> {
  const fingerprint = await commandHash(input);
  const scope = "clinic.money_account.create";
  const previous = await replay<ClinicMoneyAccount>(actor, scope, command, fingerprint, "moneyAccount");
  if (previous === "conflict") throw conflict();
  if (previous) return previous;
  const duplicate = await actor.clinicDatabase.prepare("SELECT 1 AS found FROM clinic_money_accounts WHERE name = ? COLLATE NOCASE").bind(input.name).first<{ found: number }>();
  if (duplicate) throw conflict("A money account with this name already exists.");
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const result: ClinicMoneyAccount = {
    moneyAccountId: id, ...input, currentBalance: input.openingBalance, status: "active",
    rowVersion: 1, createdAt: timestamp, updatedAt: timestamp,
  };
  const safety = { commandScope: scope, command, requestFingerprint: fingerprint, timestamp,
    action: "clinic_money_account_created", recordId: id,
    metadata: { accountType: input.accountType, openingBalance: input.openingBalance, openingDate: input.openingDate },
    statusCode: 201 as const, response: { moneyAccount: result } };
  try { await repository.insertAccount(actor, id, input, safety); }
  catch (cause) {
    const afterRace = await replay<ClinicMoneyAccount>(actor, scope, command, fingerprint, "moneyAccount");
    if (afterRace === "conflict") throw conflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  return result;
}

export async function updateMoneyAccount(actor: MoneyAccountActor, id: string, input: MoneyAccountPatchInput, command: MoneyAccountCommand): Promise<ClinicMoneyAccount> {
  if (!uuid.test(id)) throw new MoneyAccountError(404, "money_account_not_found", "Money account not found.");
  const fingerprint = await commandHash(input);
  const scope = `clinic.money_account.update.${id}`;
  const previous = await replay<ClinicMoneyAccount>(actor, scope, command, fingerprint, "moneyAccount");
  if (previous === "conflict") throw conflict();
  if (previous) return previous;
  const current = await repository.findAccountRow(actor, id);
  if (!current) throw new MoneyAccountError(404, "money_account_not_found", "Money account not found.");
  if (current.row_version !== input.expectedRowVersion) throw conflict("This money account changed. Reload it before saving.");
  const duplicate = await actor.clinicDatabase.prepare("SELECT 1 AS found FROM clinic_money_accounts WHERE name = ? COLLATE NOCASE AND clinic_money_account_id <> ?").bind(input.name, id).first<{ found: number }>();
  if (duplicate) throw conflict("A money account with this name already exists.");
  const all = await repository.listAccountRows(actor);
  const balances = await currentBalances(actor, all);
  const timestamp = new Date().toISOString();
  const result = mapAccount({ ...current, name: input.name, status: input.status,
    row_version: input.expectedRowVersion + 1, updated_by_clinic_user_id: actor.clinicUserId, updated_at: timestamp },
  balances.get(id) ?? current.opening_balance);
  const safety = { commandScope: scope, command, requestFingerprint: fingerprint, timestamp,
    action: input.status === "inactive" ? "clinic_money_account_deactivated" : "clinic_money_account_updated",
    recordId: id, metadata: { name: input.name, status: input.status, rowVersion: input.expectedRowVersion + 1 },
    statusCode: 200 as const, response: { moneyAccount: result } };
  if (!await repository.updateAccount(actor, id, input, safety)) {
    const afterRace = await replay<ClinicMoneyAccount>(actor, scope, command, fingerprint, "moneyAccount");
    if (afterRace === "conflict") throw conflict();
    if (afterRace) return afterRace;
    throw conflict("This money account changed. Reload it before saving.");
  }
  return result;
}

export async function getMoneyAccountStatement(actor: MoneyAccountActor, id: string): Promise<{ account: ClinicMoneyAccount; movements: MoneyMovement[] }> {
  if (!uuid.test(id)) throw new MoneyAccountError(404, "money_account_not_found", "Money account not found.");
  const row = await repository.findAccountRow(actor, id);
  if (!row) throw new MoneyAccountError(404, "money_account_not_found", "Money account not found.");
  const rows = await repository.listMovementRows(actor, id);
  const movements: MoneyMovement[] = [{
    movementId: `${id}:opening`, effectiveDate: row.opening_date, recordedAt: row.created_at,
    movementType: "opening_balance", direction: "in", amount: roundMoney(row.opening_balance),
    description: "Opening balance", sourceType: "money_account", sourceId: id,
    reference: null, recordedByClinicUserId: row.created_by_clinic_user_id, balanceAfter: roundMoney(row.opening_balance),
  }];
  let balance = row.opening_balance;
  const sorted = rows.filter(movement => movement.effective_date >= row.opening_date)
    .sort((left, right) => left.effective_date.localeCompare(right.effective_date)
      || left.recorded_at.localeCompare(right.recorded_at) || left.movement_id.localeCompare(right.movement_id));
  for (const movement of sorted) {
    balance += movement.direction === "in" ? movement.amount : -movement.amount;
    movements.push(mapMovement(movement, balance));
  }
  return { account: mapAccount(row, balance), movements };
}

function mapMovement(row: MoneyMovementRow, balance: number): MoneyMovement {
  return { movementId: row.movement_id, effectiveDate: row.effective_date, recordedAt: row.recorded_at,
    movementType: row.movement_type, direction: row.direction, amount: roundMoney(row.amount),
    description: row.description, sourceType: row.source_type, sourceId: row.source_id,
    reference: row.reference, recordedByClinicUserId: row.recorded_by_clinic_user_id,
    balanceAfter: roundMoney(balance) };
}

async function validateTransferAccounts(actor: MoneyAccountActor, input: MoneyTransferWriteInput): Promise<void> {
  const [from, to] = await Promise.all([
    findActiveMoneyAccount(actor, input.fromMoneyAccountId),
    findActiveMoneyAccount(actor, input.toMoneyAccountId),
  ]);
  if (!from || !to) throw new MoneyAccountError(422, "invalid_money_account_input", "Both transfer accounts must be active.");
  if (input.transferDate < from.openingDate || input.transferDate < to.openingDate) throw new MoneyAccountError(422, "invalid_money_account_input", "The transfer date cannot be earlier than either account's opening date.");
}

export async function createMoneyTransfer(actor: MoneyAccountActor, input: MoneyTransferWriteInput, command: MoneyAccountCommand): Promise<MoneyTransfer> {
  const fingerprint = await commandHash(input);
  const scope = "clinic.money_transfer.create";
  const previous = await replay<MoneyTransfer>(actor, scope, command, fingerprint, "moneyTransfer");
  if (previous === "conflict") throw conflict();
  if (previous) return previous;
  await validateTransferAccounts(actor, input);
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const result: MoneyTransfer = { moneyTransferId: id, ...input, status: "recorded",
    recordedByClinicUserId: actor.clinicUserId, recordedAt: timestamp, voidedAt: null, voidReason: null };
  const safety = { commandScope: scope, command, requestFingerprint: fingerprint, timestamp,
    action: "clinic_money_transfer_recorded", recordId: id,
    metadata: { fromMoneyAccountId: input.fromMoneyAccountId, toMoneyAccountId: input.toMoneyAccountId, amount: input.amount },
    statusCode: 201 as const, response: { moneyTransfer: result } };
  try { await repository.insertTransfer(actor, id, input, safety); }
  catch (cause) {
    const afterRace = await replay<MoneyTransfer>(actor, scope, command, fingerprint, "moneyTransfer");
    if (afterRace === "conflict") throw conflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  return result;
}

export async function voidMoneyTransfer(actor: MoneyAccountActor, id: string, value: unknown, command: MoneyAccountCommand): Promise<MoneyTransfer> {
  if (!uuid.test(id)) throw new MoneyAccountError(404, "money_account_not_found", "Money transfer not found.");
  const reason = parseVoid(value);
  const fingerprint = await commandHash({ reason });
  const scope = `clinic.money_transfer.void.${id}`;
  const previous = await replay<MoneyTransfer>(actor, scope, command, fingerprint, "moneyTransfer");
  if (previous === "conflict") throw conflict();
  if (previous) return previous;
  const current = await repository.findTransfer(actor, id);
  if (!current) throw new MoneyAccountError(404, "money_account_not_found", "Money transfer not found.");
  if (current.status !== "recorded") throw conflict("This money transfer has already been voided.");
  const timestamp = new Date().toISOString();
  const result: MoneyTransfer = { ...current, status: "voided", voidedAt: timestamp, voidReason: reason };
  const safety = { commandScope: scope, command, requestFingerprint: fingerprint, timestamp,
    action: "clinic_money_transfer_voided", recordId: id,
    metadata: { reason, fromMoneyAccountId: current.fromMoneyAccountId, toMoneyAccountId: current.toMoneyAccountId, amount: current.amount },
    statusCode: 200 as const, response: { moneyTransfer: result } };
  if (!await repository.voidTransfer(actor, id, reason, safety)) throw conflict("This money transfer changed. Reload it before voiding.");
  return result;
}
