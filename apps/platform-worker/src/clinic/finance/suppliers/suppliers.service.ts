import { findLabSupplierRow, findSupplierCommandReceipt, findSupplierRow, insertSupplierWithSafety, listActiveLabSupplierOptionRows, listLabSupplierOrderRows, listLabSupplierRows, listLabSupplierStatementRows, listSupplierRows, listSupplierStatementRows, updateSupplierWithSafety } from "./suppliers.repository";
import type { ClinicLabSupplierStatement, ClinicSupplier, ClinicSupplierStatement, LabSupplierOrderRow, SupplierActor, SupplierCommand, SupplierRow, SupplierType, SupplierUpdateInput, SupplierWriteInput } from "./suppliers.types";
import { supplierTypes } from "./suppliers.types";
import { normalizeMoney, roundMoney } from "../../shared/decimal";

export class SupplierDomainError extends Error {
  constructor(readonly status: 404 | 409 | 422, readonly code: "supplier_not_found" | "supplier_conflict" | "invalid_supplier_input", message: string) { super(message); }
}

const supplierIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function requiredText(object: Record<string, unknown>, key: string, maximum: number): string {
  const item = object[key];
  if (typeof item !== "string") throw new SupplierDomainError(422, "invalid_supplier_input", `${key} is required.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new SupplierDomainError(422, "invalid_supplier_input", `${key} is invalid.`);
  return trimmed;
}

function optionalText(object: Record<string, unknown>, key: string, maximum: number): string | null {
  const item = object[key];
  if (item === null || item === undefined || item === "") return null;
  if (typeof item !== "string") throw new SupplierDomainError(422, "invalid_supplier_input", `${key} is invalid.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new SupplierDomainError(422, "invalid_supplier_input", `${key} is invalid.`);
  return trimmed;
}

function supplierType(object: Record<string, unknown>): SupplierType {
  const item = object.supplierType;
  if (typeof item !== "string" || !(supplierTypes as readonly string[]).includes(item)) throw new SupplierDomainError(422, "invalid_supplier_input", "supplierType is invalid.");
  return item as SupplierType;
}

function validDate(object: Record<string, unknown>, key: string): string {
  const value = requiredText(object, key, 10);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!datePattern.test(value) || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new SupplierDomainError(422, "invalid_supplier_input", `${key} must be a valid YYYY-MM-DD date.`);
  return value;
}

function openingBalance(object: Record<string, unknown>): number {
  const item = normalizeMoney(object.openingBalanceAmount);
  if (item === null || Math.abs(item) > 100_000_000) throw new SupplierDomainError(422, "invalid_supplier_input", "openingBalanceAmount must be an NPR amount with at most two decimal places.");
  return item;
}

function active(object: Record<string, unknown>): boolean {
  if (typeof object.active !== "boolean") throw new SupplierDomainError(422, "invalid_supplier_input", "active is required.");
  return object.active;
}

export function parseSupplierWriteInput(input: unknown): SupplierWriteInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new SupplierDomainError(422, "invalid_supplier_input", "A supplier is required.");
  const object = input as Record<string, unknown>;
  const email = optionalText(object, "email", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new SupplierDomainError(422, "invalid_supplier_input", "email is invalid.");
  return {
    name: requiredText(object, "name", 160),
    supplierType: supplierType(object),
    contactPerson: optionalText(object, "contactPerson", 160),
    phone: optionalText(object, "phone", 40),
    email,
    address: optionalText(object, "address", 500),
    openingBalanceAmount: openingBalance(object),
    openingBalanceAsOf: validDate(object, "openingBalanceAsOf"),
    active: active(object),
  };
}

export function parseSupplierUpdateInput(input: unknown): SupplierUpdateInput {
  const writeInput = parseSupplierWriteInput(input);
  const expectedRowVersion = (input as Record<string, unknown>).expectedRowVersion;
  if (!Number.isSafeInteger(expectedRowVersion) || (expectedRowVersion as number) < 1) throw new SupplierDomainError(422, "invalid_supplier_input", "expectedRowVersion is required.");
  return { ...writeInput, expectedRowVersion: expectedRowVersion as number };
}

export async function readSupplierType(actor: SupplierActor, supplierId: string): Promise<SupplierType> {
  if (!supplierIdPattern.test(supplierId)) throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
  const row = await findSupplierRow(actor, supplierId);
  if (!row) throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
  return row.supplier_type;
}

function supplier(row: SupplierRow): ClinicSupplier {
  return {
    supplierId: row.supplier_id, name: row.name, supplierType: row.supplier_type,
    contactPerson: row.contact_person, phone: row.phone, email: row.email, address: row.address,
    openingBalanceAmount: roundMoney(row.opening_balance_amount), openingBalanceAsOf: row.opening_balance_as_of,
    active: row.active === 1, currentDueAmount: roundMoney(row.current_due_amount),
    createdAt: row.created_at, updatedAt: row.updated_at, rowVersion: row.row_version,
  };
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function replayCommand(actor: SupplierActor, scope: string, command: SupplierCommand, requestFingerprint: string): Promise<ClinicSupplier | "conflict" | null> {
  const receipt = await findSupplierCommandReceipt(actor, scope, command.idempotencyKey);
  if (!receipt) return null;
  if (receipt.request_fingerprint !== requestFingerprint) return "conflict";
  try {
    const parsed = JSON.parse(receipt.response_json) as { supplier?: ClinicSupplier };
    if (!parsed.supplier || receipt.status_code < 200 || receipt.status_code > 299) throw new Error("invalid_supplier_receipt");
    return parsed.supplier;
  } catch { throw new Error("invalid_supplier_receipt"); }
}

const commandConflict = () => new SupplierDomainError(409, "supplier_conflict", "This request key was already used with different supplier details.");

export async function listSuppliers(actor: SupplierActor): Promise<ClinicSupplier[]> { return (await listSupplierRows(actor)).map(supplier); }
export async function listLabSuppliers(actor: SupplierActor): Promise<ClinicSupplier[]> { return (await listLabSupplierRows(actor)).map(supplier); }
export async function listActiveLabSupplierOptions(actor: SupplierActor): Promise<Array<{ supplierId: string; name: string }>> {
  return (await listActiveLabSupplierOptionRows(actor)).map((row) => ({ supplierId: row.supplier_id, name: row.name }));
}

export async function supplierStatement(actor: SupplierActor, supplierId: string): Promise<ClinicSupplierStatement> {
  if (!supplierIdPattern.test(supplierId)) throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
  const [row, rows] = await Promise.all([findSupplierRow(actor, supplierId), listSupplierStatementRows(actor, supplierId)]);
  if (!row) throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
  let balance = 0;
  const entries = rows.map((entry) => { balance += (entry.due ?? 0) - (entry.paid ?? 0); return { key: `${entry.entry_kind}:${entry.entry_id}`, kind: entry.entry_kind, date: entry.entry_date, description: entry.description, due: entry.due, paid: entry.paid, balance }; });
  return { supplier: supplier(row), totalPurchasedAmount: rows.filter((entry) => entry.entry_kind === "purchase").reduce((sum, entry) => sum + (entry.due ?? 0), 0), totalPaidAmount: rows.filter((entry) => entry.entry_kind === "payment").reduce((sum, entry) => sum + (entry.paid ?? 0), 0), currentDueAmount: row.current_due_amount, entries };
}

function labOrder(row: LabSupplierOrderRow) {
  return {
    labOrderId: row.lab_order_id, patientId: row.patient_id, patientNumber: row.patient_number,
    patientName: row.patient_name, chiefComplaintId: row.chief_complaint_id, supplierId: row.supplier_id,
    labNameSnapshot: row.lab_name_snapshot, labWorkName: row.lab_work_name, toothScope: row.tooth_scope,
    shade: row.shade, requestedOn: row.requested_on, sentOn: row.sent_on, receivedOn: row.received_on,
    fittedOn: row.fitted_on, status: row.status, clinicalNote: row.clinical_note, receptionNote: row.reception_note, createdAt: row.created_at,
    updatedAt: row.updated_at, rowVersion: row.row_version,
  };
}

export async function labSupplierStatement(actor: SupplierActor, supplierId: string): Promise<ClinicLabSupplierStatement> {
  if (!supplierIdPattern.test(supplierId)) throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
  const [row, rows, orderRows] = await Promise.all([
    findLabSupplierRow(actor, supplierId),
    listLabSupplierStatementRows(actor, supplierId),
    listLabSupplierOrderRows(actor, supplierId),
  ]);
  if (!row) throw new SupplierDomainError(404, "supplier_not_found", "Lab supplier not found.");
  let balance = 0;
  const entries = rows.map((entry) => {
    balance += (entry.due ?? 0) - (entry.paid ?? 0);
    return { key: `${entry.entry_kind}:${entry.entry_id}`, kind: entry.entry_kind, date: entry.entry_date, description: entry.description, due: entry.due, paid: entry.paid, balance };
  });
  const totalLabBillAmount = rows.filter((entry) => entry.entry_kind === "purchase").reduce((sum, entry) => sum + (entry.due ?? 0), 0);
  const totalPaidAmount = rows.filter((entry) => entry.entry_kind === "payment").reduce((sum, entry) => sum + (entry.paid ?? 0), 0);
  return {
    supplier: supplier(row),
    totalPurchasedAmount: totalLabBillAmount,
    totalLabBillAmount,
    totalPaidAmount,
    currentDueAmount: balance,
    entries,
    labOrders: orderRows.map(labOrder),
  };
}

export async function createSupplier(actor: SupplierActor, input: SupplierWriteInput, command: SupplierCommand): Promise<ClinicSupplier> {
  const requestFingerprint = await fingerprint(input);
  const replay = await replayCommand(actor, "clinic.supplier.create", command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const supplierId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const result: ClinicSupplier = { supplierId, ...input, currentDueAmount: input.openingBalanceAmount, createdAt: timestamp, updatedAt: timestamp, rowVersion: 1 };
  const safety = { commandScope: "clinic.supplier.create", idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 201 as const, action: "supplier_created" as const, response: result };
  try { await insertSupplierWithSafety(actor, supplierId, input, safety); }
  catch (cause) {
    const afterRace = await replayCommand(actor, safety.commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  return result;
}

export async function changeSupplier(actor: SupplierActor, supplierId: string, input: SupplierUpdateInput, command: SupplierCommand): Promise<ClinicSupplier> {
  if (!supplierIdPattern.test(supplierId)) throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
  const requestFingerprint = await fingerprint(input);
  const commandScope = `clinic.supplier.update.${supplierId}`;
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const current = await findSupplierRow(actor, supplierId);
  if (!current) throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
  const timestamp = new Date().toISOString();
  const { expectedRowVersion, ...writeInput } = input;
  const result: ClinicSupplier = { supplierId, ...writeInput, currentDueAmount: current.current_due_amount, createdAt: current.created_at, updatedAt: timestamp, rowVersion: expectedRowVersion + 1 };
  const safety = { commandScope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 200 as const, action: "supplier_updated" as const, response: result };
  let changed: boolean;
  try { changed = await updateSupplierWithSafety(actor, supplierId, writeInput, expectedRowVersion, safety); }
  catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  if (changed) return result;
  if (await findSupplierRow(actor, supplierId)) throw new SupplierDomainError(409, "supplier_conflict", "This supplier changed. Reload it before saving.");
  throw new SupplierDomainError(404, "supplier_not_found", "Supplier not found.");
}
