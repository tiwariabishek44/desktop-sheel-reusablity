import {
  correctOperatingExpenseWithSafety,
  findDefaultActiveBranchId,
  findOperatingExpenseCommandReceipt,
  findOperatingExpenseRow,
  insertOperatingExpenseWithSafety,
  listOperatingExpenseRows,
  voidOperatingExpenseWithSafety,
} from "./operatingExpenses.repository";
import {
  operatingExpenseCategories,
  operatingExpensePaymentMethods,
  type ClinicOperatingExpense,
  type OperatingExpenseActor,
  type OperatingExpenseCommand,
  type OperatingExpenseCorrectionInput,
  type OperatingExpenseRow,
  type OperatingExpenseVoidInput,
  type OperatingExpenseWriteInput,
} from "./operatingExpenses.types";
import { normalizeMoney, roundMoney } from "../../shared/decimal";
import { clinicTodayISO } from "../../shared/date";

export class OperatingExpenseDomainError extends Error {
  constructor(readonly status: 404 | 409 | 422, readonly code: "operating_expense_not_found" | "operating_expense_conflict" | "invalid_operating_expense_input", message: string) { super(message); }
}

const operatingExpenseIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requiredText(object: Record<string, unknown>, key: string, maximum: number): string {
  const item = object[key];
  if (typeof item !== "string") throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", `${key} is required.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", `${key} is invalid.`);
  return trimmed;
}

function optionalText(object: Record<string, unknown>, key: string, maximum: number): string | null {
  const item = object[key];
  if (item === null || item === undefined || item === "") return null;
  if (typeof item !== "string") throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", `${key} is invalid.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", `${key} is invalid.`);
  return trimmed;
}

function oneOf<T extends readonly string[]>(object: Record<string, unknown>, key: string, values: T): T[number] {
  const value = object[key];
  if (typeof value !== "string" || !values.includes(value)) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", `${key} is invalid.`);
  return value as T[number];
}

function validDate(object: Record<string, unknown>, key: string): string {
  const value = requiredText(object, key, 10);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!datePattern.test(value) || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", `${key} must be a valid YYYY-MM-DD date.`);
  return value;
}

function amount(object: Record<string, unknown>): number {
  const value = normalizeMoney(object.amount);
  if (value === null || value <= 0 || value > 100_000_000) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "amount must be a positive NPR amount with at most two decimal places.");
  return value;
}

export function parseOperatingExpenseWriteInput(input: unknown): OperatingExpenseWriteInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "An operating expense is required.");
  const object = input as Record<string, unknown>;
  const moneyAccountId = optionalText(object, "moneyAccountId", 36);
  if (!moneyAccountId || !uuidPattern.test(moneyAccountId)) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "Choose an active money account for the expense.");
  const expenseDate = validDate(object, "expenseDate");
  if (expenseDate > clinicTodayISO()) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "Expense date cannot be in the future.");
  return {
    expenseDate,
    category: oneOf(object, "category", operatingExpenseCategories),
    amount: amount(object),
    payee: optionalText(object, "payee", 160),
    paymentMethod: oneOf(object, "paymentMethod", operatingExpensePaymentMethods),
    moneyAccountId,
    paymentReference: optionalText(object, "paymentReference", 160),
    note: optionalText(object, "note", 1_000),
  };
}

export function parseOperatingExpenseVoidInput(input: unknown): OperatingExpenseVoidInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "A void reason is required.");
  return { reason: requiredText(input as Record<string, unknown>, "reason", 500) };
}

export function parseOperatingExpenseCorrectionInput(input: unknown): OperatingExpenseCorrectionInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "An operating expense correction is required.");
  const object = input as Record<string, unknown>;
  return {
    replacement: parseOperatingExpenseWriteInput(object.replacement),
    reason: requiredText(object, "reason", 500),
  };
}

function operatingExpense(row: OperatingExpenseRow): ClinicOperatingExpense {
  return {
    operatingExpenseId: row.operating_expense_id,
    branchId: row.branch_id,
    expenseDate: row.expense_date,
    category: row.category,
    amount: roundMoney(row.amount),
    payee: row.payee,
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    moneyAccountId: row.money_account_id,
    note: row.note,
    status: row.status,
    voidedAt: row.voided_at,
    voidReason: row.void_reason,
    createdAt: row.created_at,
  };
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function replayCommand(actor: OperatingExpenseActor, scope: string, command: OperatingExpenseCommand, requestFingerprint: string): Promise<ClinicOperatingExpense | "conflict" | null> {
  const receipt = await findOperatingExpenseCommandReceipt(actor, scope, command.idempotencyKey);
  if (!receipt) return null;
  if (receipt.request_fingerprint !== requestFingerprint) return "conflict";
  try {
    const parsed = JSON.parse(receipt.response_json) as { operatingExpense?: ClinicOperatingExpense };
    if (!parsed.operatingExpense || receipt.status_code < 200 || receipt.status_code > 299) throw new Error("invalid_operating_expense_receipt");
    return parsed.operatingExpense;
  } catch { throw new Error("invalid_operating_expense_receipt"); }
}

const commandConflict = () => new OperatingExpenseDomainError(409, "operating_expense_conflict", "This request key was already used with different operating-expense details.");

async function validateMoneyAccount(actor: OperatingExpenseActor, moneyAccountId: string, expenseDate: string): Promise<void> {
  const account = await actor.clinicDatabase.prepare(
    `SELECT opening_date FROM clinic_money_accounts
      WHERE clinic_money_account_id = ? AND status = 'active'`,
  ).bind(moneyAccountId).first<{ opening_date: string }>();
  if (!account) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "Choose an active money account for the expense.");
  if (expenseDate < account.opening_date) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "The expense date cannot be earlier than the account opening date.");
}

export async function listOperatingExpenses(actor: OperatingExpenseActor): Promise<ClinicOperatingExpense[]> {
  return (await listOperatingExpenseRows(actor)).map(operatingExpense);
}

export async function createOperatingExpense(actor: OperatingExpenseActor, input: OperatingExpenseWriteInput, command: OperatingExpenseCommand): Promise<ClinicOperatingExpense> {
  const requestFingerprint = await fingerprint(input);
  const commandScope = "clinic.operating_expense.create";
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const branchId = await findDefaultActiveBranchId(actor);
  if (!branchId) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "An active default clinic branch is required before recording an expense.");
  await validateMoneyAccount(actor, input.moneyAccountId, input.expenseDate);
  const operatingExpenseId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const result: ClinicOperatingExpense = {
    operatingExpenseId, branchId, ...input, status: "recorded", voidedAt: null, voidReason: null, createdAt: timestamp,
  };
  const safety = { commandScope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 201 as const, action: "operating_expense_recorded" as const, response: result };
  try { await insertOperatingExpenseWithSafety(actor, operatingExpenseId, branchId, input, safety); }
  catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  return result;
}

export async function voidOperatingExpense(actor: OperatingExpenseActor, operatingExpenseId: string, input: OperatingExpenseVoidInput, command: OperatingExpenseCommand): Promise<ClinicOperatingExpense> {
  if (!operatingExpenseIdPattern.test(operatingExpenseId)) throw new OperatingExpenseDomainError(404, "operating_expense_not_found", "Operating expense not found.");
  const requestFingerprint = await fingerprint(input);
  const commandScope = `clinic.operating_expense.void.${operatingExpenseId}`;
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const current = await findOperatingExpenseRow(actor, operatingExpenseId);
  if (!current) throw new OperatingExpenseDomainError(404, "operating_expense_not_found", "Operating expense not found.");
  if (current.status !== "recorded") throw new OperatingExpenseDomainError(409, "operating_expense_conflict", "This operating expense has already been voided.");
  const timestamp = new Date().toISOString();
  const result: ClinicOperatingExpense = { ...operatingExpense(current), status: "voided", voidedAt: timestamp, voidReason: input.reason };
  const safety = { commandScope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 200 as const, action: "operating_expense_voided" as const, response: result };
  let changed: boolean;
  try { changed = await voidOperatingExpenseWithSafety(actor, operatingExpenseId, input.reason, safety); }
  catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  if (changed) return result;
  if (await findOperatingExpenseRow(actor, operatingExpenseId)) throw new OperatingExpenseDomainError(409, "operating_expense_conflict", "This operating expense changed. Reload it before voiding.");
  throw new OperatingExpenseDomainError(404, "operating_expense_not_found", "Operating expense not found.");
}

export async function correctOperatingExpense(actor: OperatingExpenseActor, operatingExpenseId: string, input: OperatingExpenseCorrectionInput, command: OperatingExpenseCommand): Promise<ClinicOperatingExpense> {
  if (!operatingExpenseIdPattern.test(operatingExpenseId)) throw new OperatingExpenseDomainError(404, "operating_expense_not_found", "Operating expense not found.");
  const requestFingerprint = await fingerprint(input);
  const commandScope = `clinic.operating_expense.correct.${operatingExpenseId}`;
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const [current, branchId] = await Promise.all([findOperatingExpenseRow(actor, operatingExpenseId), findDefaultActiveBranchId(actor)]);
  if (!current) throw new OperatingExpenseDomainError(404, "operating_expense_not_found", "Operating expense not found.");
  if (current.status !== "recorded") throw new OperatingExpenseDomainError(409, "operating_expense_conflict", "This operating expense has already been voided or corrected.");
  if (!branchId) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "An active default clinic branch is required before correcting an expense.");
  await validateMoneyAccount(actor, input.replacement.moneyAccountId, input.replacement.expenseDate);
  const replacementExpenseId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const result: ClinicOperatingExpense = { operatingExpenseId: replacementExpenseId, branchId, ...input.replacement, status: "recorded", voidedAt: null, voidReason: null, createdAt: timestamp };
  const safety = { commandScope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 201 as const, action: "operating_expense_corrected" as const, response: result };
  try {
    if (await correctOperatingExpenseWithSafety(actor, operatingExpenseId, replacementExpenseId, branchId, input.replacement, input.reason, safety)) return result;
  } catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  throw new OperatingExpenseDomainError(409, "operating_expense_conflict", "This operating expense changed. Reload it before correcting.");
}
