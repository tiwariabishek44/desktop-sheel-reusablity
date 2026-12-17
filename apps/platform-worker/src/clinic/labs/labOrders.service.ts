import { activeLabSupplier, assignLabOrder as persistAssignment, findLabOrderCommandReceipt, findLabOrderRow, insertLabOrder, insertLabRequest, listLabOrderRows, patientAndComplaintExist, unassignLabOrder, updateLabOrder } from "./labOrders.repository";
import type { ClinicLabOrder, LabOrderActor, LabOrderAssignmentInput, LabOrderCommand, LabOrderCreateInput, LabOrderStatus, LabOrderUpdateInput, LabRequestCreateInput } from "./labOrders.types";
import { labOrderStatuses } from "./labOrders.types";

export class LabOrderDomainError extends Error {
  constructor(readonly status: 404 | 409 | 422, readonly code: "lab_order_not_found" | "lab_order_conflict" | "invalid_lab_order_input", message: string) { super(message); }
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
function uuid(value: unknown, key: string): string { if (typeof value !== "string" || !uuidPattern.test(value)) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${key} is invalid.`); return value; }
function text(value: unknown, key: string, max: number, required = false): string | null {
  if (value === null || value === undefined || value === "") { if (required) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${key} is required.`); return null; }
  if (typeof value !== "string") throw new LabOrderDomainError(422, "invalid_lab_order_input", `${key} is invalid.`);
  const trimmed = value.trim(); if (!trimmed || trimmed.length > max) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${key} is invalid.`); return trimmed;
}
function date(value: unknown, key: string, required = false): string | null {
  if (value === null || value === undefined || value === "") { if (required) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${key} is required.`); return null; }
  if (typeof value !== "string" || !datePattern.test(value)) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${key} must be a valid YYYY-MM-DD date.`);
  const parsed = new Date(`${value}T00:00:00.000Z`); if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${key} must be a valid YYYY-MM-DD date.`); return value;
}
function nonPendingStatus(value: unknown, required = false): Exclude<LabOrderStatus, "pending_assignment"> {
  if (value === undefined || value === null || value === "") { if (!required) return "sent"; throw new LabOrderDomainError(422, "invalid_lab_order_input", "status is required."); }
  if (typeof value !== "string" || value === "pending_assignment" || !(labOrderStatuses as readonly string[]).includes(value)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "status is invalid.");
  return value as Exclude<LabOrderStatus, "pending_assignment">;
}
function map(row: import("./labOrders.types").LabOrderRow): ClinicLabOrder {
  return { labOrderId: row.lab_order_id, patientId: row.patient_id, patientNumber: row.patient_number, patientName: row.patient_name, chiefComplaintId: row.chief_complaint_id, supplierId: row.supplier_id, labNameSnapshot: row.lab_name_snapshot, labWorkName: row.lab_work_name, toothScope: row.tooth_scope, shade: row.shade, requestedOn: row.requested_on, sentOn: row.sent_on, receivedOn: row.received_on, fittedOn: row.fitted_on, status: row.status, clinicalNote: row.clinical_note, receptionNote: row.reception_note, createdAt: row.created_at, updatedAt: row.updated_at, rowVersion: row.row_version };
}

export function parseLabOrderCreateInput(value: unknown): LabOrderCreateInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "A lab order is required.");
  const object = value as Record<string, unknown>; const requestedOn = date(object.requestedOn, "requestedOn", true) as string;
  const sentOn = date(object.sentOn, "sentOn"); const receivedOn = date(object.receivedOn, "receivedOn"); const fittedOn = date(object.fittedOn, "fittedOn"); const status = nonPendingStatus(object.status);
  if (status === "received" && !receivedOn) throw new LabOrderDomainError(422, "invalid_lab_order_input", "receivedOn is required for a received order.");
  if (status === "fitted" && (!receivedOn || !fittedOn)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "receivedOn and fittedOn are required for a fitted order.");
  return { patientId: uuid(object.patientId, "patientId"), chiefComplaintId: uuid(object.chiefComplaintId, "chiefComplaintId"), supplierId: uuid(object.supplierId, "supplierId"), labWorkName: text(object.labWorkName, "labWorkName", 160, true) as string, toothScope: text(object.toothScope, "toothScope", 80), shade: text(object.shade, "shade", 40), requestedOn, sentOn: sentOn ?? requestedOn, receivedOn, fittedOn, status, note: text(object.note, "note", 2_000) };
}
export function parseLabRequestCreateInput(value: unknown): LabRequestCreateInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "A lab request is required.");
  const object = value as Record<string, unknown>;
  for (const forbidden of ["supplierId", "status", "sentOn", "receivedOn", "fittedOn", "receptionNote", "requestedOn"]) if (object[forbidden] !== undefined) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${forbidden} is assigned by reception or the system.`);
  return { patientId: uuid(object.patientId, "patientId"), chiefComplaintId: uuid(object.chiefComplaintId, "chiefComplaintId"), labWorkName: text(object.labWorkName, "labWorkName", 160) ?? "", toothScope: text(object.toothScope, "toothScope", 80), shade: text(object.shade, "shade", 40), clinicalNote: text(object.clinicalNote, "clinicalNote", 2_000) };
}
export function parseLabOrderAssignmentInput(value: unknown): LabOrderAssignmentInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "A lab assignment is required.");
  const object = value as Record<string, unknown>; const expectedRowVersion = object.expectedRowVersion;
  if (typeof expectedRowVersion !== "number" || !Number.isSafeInteger(expectedRowVersion) || expectedRowVersion < 1) throw new LabOrderDomainError(422, "invalid_lab_order_input", "expectedRowVersion is required.");
  return {
    supplierId: uuid(object.supplierId, "supplierId"),
    labWorkName: text(object.labWorkName, "labWorkName", 160, true) as string,
    toothScope: text(object.toothScope, "toothScope", 80),
    shade: text(object.shade, "shade", 40),
    sentOn: date(object.sentOn, "sentOn", true) as string,
    receptionNote: text(object.receptionNote, "receptionNote", 2_000),
    expectedRowVersion,
  };
}
export function parseLabOrderUpdateInput(value: unknown): LabOrderUpdateInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "A lab order update is required.");
  const object = value as Record<string, unknown>; const expectedRowVersion = object.expectedRowVersion;
  if (typeof expectedRowVersion !== "number" || !Number.isSafeInteger(expectedRowVersion) || expectedRowVersion < 1) throw new LabOrderDomainError(422, "invalid_lab_order_input", "expectedRowVersion is required.");
  for (const forbidden of ["supplierId", "labWorkName", "toothScope", "shade", "clinicalNote", "note"]) if (object[forbidden] !== undefined) throw new LabOrderDomainError(422, "invalid_lab_order_input", `${forbidden} cannot be changed after the doctor submits the request.`);
  const input: LabOrderUpdateInput = { expectedRowVersion };
  if (object.clearAssignment !== undefined && typeof object.clearAssignment !== "boolean") throw new LabOrderDomainError(422, "invalid_lab_order_input", "clearAssignment is invalid.");
  if (object.status !== undefined) {
    if (typeof object.status !== "string" || !(labOrderStatuses as readonly string[]).includes(object.status)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "status is invalid.");
    input.status = object.status as LabOrderStatus;
  }
  if (object.clearAssignment === true) {
    if (input.status !== "pending_assignment") throw new LabOrderDomainError(422, "invalid_lab_order_input", "Clearing a lab assignment must return the order to pending.");
    if (object.receivedOn !== undefined || object.fittedOn !== undefined || object.receptionNote !== undefined) throw new LabOrderDomainError(422, "invalid_lab_order_input", "Dispatch clearing cannot change other lab details.");
    input.clearAssignment = true;
  } else if (input.status === "pending_assignment") {
    throw new LabOrderDomainError(422, "invalid_lab_order_input", "Use clearAssignment when returning an order to pending.");
  }
  if (object.receivedOn !== undefined) input.receivedOn = date(object.receivedOn, "receivedOn");
  if (object.fittedOn !== undefined) input.fittedOn = date(object.fittedOn, "fittedOn");
  if (object.receptionNote !== undefined) input.receptionNote = text(object.receptionNote, "receptionNote", 2_000);
  return input;
}
async function fingerprint(value: unknown): Promise<string> { const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value))); return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""); }
async function replay(actor: LabOrderActor, scope: string, command: LabOrderCommand, requestFingerprint: string): Promise<ClinicLabOrder | "conflict" | null> {
  const receipt = await findLabOrderCommandReceipt(actor, scope, command.idempotencyKey); if (!receipt) return null; if (receipt.request_fingerprint !== requestFingerprint) return "conflict";
  const payload = JSON.parse(receipt.response_json) as { labOrder?: ClinicLabOrder }; if (!payload.labOrder) throw new Error("invalid_lab_order_receipt"); return payload.labOrder;
}
const conflict = () => new LabOrderDomainError(409, "lab_order_conflict", "This request key was already used with different lab order details.");
const safety = (scope: string, command: LabOrderCommand, requestFingerprint: string, action: string, response: ClinicLabOrder, statusCode: 200 | 201, timestamp: string) => ({ commandScope: scope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, action, response, statusCode, timestamp });
export async function listLabOrders(actor: LabOrderActor, patientId?: string): Promise<ClinicLabOrder[]> { if (patientId) uuid(patientId, "patientId"); return (await listLabOrderRows(actor, patientId)).map(map); }

export async function createLabOrder(actor: LabOrderActor, input: LabOrderCreateInput, command: LabOrderCommand): Promise<ClinicLabOrder> {
  const scope = "clinic.lab_order.create", requestFingerprint = await fingerprint(input), existing = await replay(actor, scope, command, requestFingerprint); if (existing === "conflict") throw conflict(); if (existing) return existing;
  const patient = await patientAndComplaintExist(actor, input.patientId, input.chiefComplaintId); if (!patient) throw new LabOrderDomainError(404, "lab_order_not_found", "The patient complaint was not found or is no longer open.");
  const supplier = await activeLabSupplier(actor, input.supplierId); if (!supplier) throw new LabOrderDomainError(422, "invalid_lab_order_input", "Select an active lab supplier.");
  const timestamp = new Date().toISOString(), id = crypto.randomUUID(); const result: ClinicLabOrder = { labOrderId: id, patientId: input.patientId, patientNumber: patient.patient_number, patientName: patient.patient_name, chiefComplaintId: input.chiefComplaintId, supplierId: input.supplierId, labNameSnapshot: supplier.name, labWorkName: input.labWorkName, toothScope: input.toothScope, shade: input.shade, requestedOn: input.requestedOn, sentOn: input.sentOn, receivedOn: input.receivedOn, fittedOn: input.fittedOn, status: input.status, clinicalNote: input.note, receptionNote: null, createdAt: timestamp, updatedAt: timestamp, rowVersion: 1 };
  try { await insertLabOrder(actor, id, input, supplier.name, safety(scope, command, requestFingerprint, "lab_order_created", result, 201, timestamp)); } catch (cause) { const after = await replay(actor, scope, command, requestFingerprint); if (after === "conflict") throw conflict(); if (after) return after; throw cause; }
  const saved = await findLabOrderRow(actor, id); return saved ? map(saved) : result;
}
export async function createLabRequest(actor: LabOrderActor, input: LabRequestCreateInput, command: LabOrderCommand): Promise<ClinicLabOrder> {
  const scope = "clinic.lab_request.create", requestFingerprint = await fingerprint(input), existing = await replay(actor, scope, command, requestFingerprint); if (existing === "conflict") throw conflict(); if (existing) return existing;
  const patient = await patientAndComplaintExist(actor, input.patientId, input.chiefComplaintId); if (!patient) throw new LabOrderDomainError(404, "lab_order_not_found", "The patient complaint was not found or is no longer open.");
  const timestamp = new Date().toISOString(), id = crypto.randomUUID(), requestedOn = timestamp.slice(0, 10); const result: ClinicLabOrder = { labOrderId: id, patientId: input.patientId, patientNumber: patient.patient_number, patientName: patient.patient_name, chiefComplaintId: input.chiefComplaintId, supplierId: null, labNameSnapshot: null, labWorkName: input.labWorkName, toothScope: input.toothScope, shade: input.shade, requestedOn, sentOn: null, receivedOn: null, fittedOn: null, status: "pending_assignment", clinicalNote: input.clinicalNote, receptionNote: null, createdAt: timestamp, updatedAt: timestamp, rowVersion: 1 };
  try { await insertLabRequest(actor, id, input, requestedOn, safety(scope, command, requestFingerprint, "lab_request_created", result, 201, timestamp)); } catch (cause) { const after = await replay(actor, scope, command, requestFingerprint); if (after === "conflict") throw conflict(); if (after) return after; throw cause; }
  const saved = await findLabOrderRow(actor, id); return saved ? map(saved) : result;
}
export async function assignLabRequest(actor: LabOrderActor, id: string, input: LabOrderAssignmentInput, command: LabOrderCommand): Promise<ClinicLabOrder> {
  if (!uuidPattern.test(id)) throw new LabOrderDomainError(404, "lab_order_not_found", "Lab order not found."); const current = await findLabOrderRow(actor, id); if (!current) throw new LabOrderDomainError(404, "lab_order_not_found", "Lab order not found."); if (current.status !== "pending_assignment") throw new LabOrderDomainError(409, "lab_order_conflict", "This lab request has already been assigned.");
  const scope = `clinic.lab_order.assign.${id}`, requestFingerprint = await fingerprint(input), existing = await replay(actor, scope, command, requestFingerprint); if (existing === "conflict") throw conflict(); if (existing) return existing;
  const supplier = await activeLabSupplier(actor, input.supplierId); if (!supplier) throw new LabOrderDomainError(422, "invalid_lab_order_input", "Select an active lab supplier."); const timestamp = new Date().toISOString(); const result: ClinicLabOrder = { ...map(current), supplierId: input.supplierId, labNameSnapshot: supplier.name, labWorkName: input.labWorkName, toothScope: input.toothScope, shade: input.shade, sentOn: input.sentOn, receptionNote: input.receptionNote, status: "sent", updatedAt: timestamp, rowVersion: input.expectedRowVersion + 1 };
  try { if (await persistAssignment(actor, result, input, supplier.name, safety(scope, command, requestFingerprint, "lab_request_assigned", result, 200, timestamp))) { const saved = await findLabOrderRow(actor, id); return saved ? map(saved) : result; } } catch (cause) { const after = await replay(actor, scope, command, requestFingerprint); if (after === "conflict") throw conflict(); if (after) return after; throw cause; }
  throw new LabOrderDomainError(409, "lab_order_conflict", "This lab request changed. Reload it before assigning.");
}
export async function changeLabOrder(actor: LabOrderActor, id: string, input: LabOrderUpdateInput, command: LabOrderCommand): Promise<ClinicLabOrder> {
  if (!uuidPattern.test(id)) throw new LabOrderDomainError(404, "lab_order_not_found", "Lab order not found."); const current = await findLabOrderRow(actor, id); if (!current) throw new LabOrderDomainError(404, "lab_order_not_found", "Lab order not found."); if (current.status === "cancelled") throw new LabOrderDomainError(409, "lab_order_conflict", "A cancelled lab order cannot be edited.");
  const scope = `clinic.lab_order.update.${id}`, requestFingerprint = await fingerprint(input), existing = await replay(actor, scope, command, requestFingerprint); if (existing === "conflict") throw conflict(); if (existing) return existing; const nextStatus = input.status ?? current.status; const transitionDate = new Date().toISOString().slice(0, 10); const effective = { ...input };
  if (current.status === "fitted" && nextStatus !== "fitted") throw new LabOrderDomainError(409, "lab_order_conflict", "A fitted lab order cannot move backwards.");
  if (input.clearAssignment) {
    if (current.status !== "sent" || nextStatus !== "pending_assignment") throw new LabOrderDomainError(409, "lab_order_conflict", "Only a sent lab order can be returned to pending.");
    const timestamp = new Date().toISOString();
    const result: ClinicLabOrder = { ...map(current), supplierId: null, labNameSnapshot: null, sentOn: null, receivedOn: null, fittedOn: null, status: "pending_assignment", updatedAt: timestamp, rowVersion: input.expectedRowVersion + 1 };
    try { if (await unassignLabOrder(actor, result, input, safety(scope, command, requestFingerprint, "lab_order_unassigned", result, 200, timestamp))) { const saved = await findLabOrderRow(actor, id); return saved ? map(saved) : result; } } catch (cause) { const after = await replay(actor, scope, command, requestFingerprint); if (after === "conflict") throw conflict(); if (after) return after; throw cause; }
    throw new LabOrderDomainError(409, "lab_order_conflict", "This lab order changed. Reload it before clearing its assignment.");
  }
  if (current.status === "pending_assignment") throw new LabOrderDomainError(409, "lab_order_conflict", "Assign a lab supplier before updating this request.");
  if (nextStatus === "received" && !effective.receivedOn) effective.receivedOn = transitionDate; if (nextStatus === "fitted") { if (!effective.receivedOn && !current.received_on) effective.receivedOn = transitionDate; if (!effective.fittedOn) effective.fittedOn = transitionDate; }
  if (nextStatus === "received" && !(effective.receivedOn ?? current.received_on)) throw new LabOrderDomainError(422, "invalid_lab_order_input", "receivedOn is required for a received order."); if (nextStatus === "fitted" && (!(effective.receivedOn ?? current.received_on) || !(effective.fittedOn ?? current.fitted_on))) throw new LabOrderDomainError(422, "invalid_lab_order_input", "receivedOn and fittedOn are required for a fitted order.");
  const timestamp = new Date().toISOString(), result: ClinicLabOrder = { ...map(current), receivedOn: effective.receivedOn === undefined ? current.received_on : effective.receivedOn, fittedOn: effective.fittedOn === undefined ? current.fitted_on : effective.fittedOn, status: nextStatus, receptionNote: effective.receptionNote === undefined ? current.reception_note : effective.receptionNote, updatedAt: timestamp, rowVersion: input.expectedRowVersion + 1 };
  try { if (await updateLabOrder(actor, result, effective, safety(scope, command, requestFingerprint, "lab_order_updated", result, 200, timestamp))) { const saved = await findLabOrderRow(actor, id); return saved ? map(saved) : result; } } catch (cause) { const after = await replay(actor, scope, command, requestFingerprint); if (after === "conflict") throw conflict(); if (after) return after; throw cause; }
  throw new LabOrderDomainError(409, "lab_order_conflict", "This lab order changed. Reload it before saving.");
}
