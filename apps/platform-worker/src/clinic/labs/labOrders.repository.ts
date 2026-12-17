import type { ClinicLabOrder, LabOrderActor, LabOrderAssignmentInput, LabOrderCommandReceiptRow, LabOrderCreateInput, LabOrderRow, LabOrderUpdateInput } from "./labOrders.types";

const columns = `lo.lab_order_id, lo.patient_id, p.patient_number, p.full_name AS patient_name,
  lo.chief_complaint_id, lo.supplier_id, lo.lab_name_snapshot, lo.lab_work_name, lo.tooth_scope,
  lo.shade, lo.requested_on, lo.sent_on, lo.received_on, lo.fitted_on, lo.status, lo.clinical_note, lo.reception_note,
  lo.created_at, lo.updated_at, lo.created_by_clinic_user_id, lo.updated_by_clinic_user_id, lo.row_version`;

export async function listLabOrderRows(actor: LabOrderActor, patientId?: string): Promise<LabOrderRow[]> {
  const where = patientId ? "WHERE lo.patient_id = ?" : "";
  const statement = actor.clinicDatabase.prepare(`SELECT ${columns} FROM lab_orders_v2 lo JOIN patients p ON p.patient_id = lo.patient_id ${where} ORDER BY COALESCE(lo.requested_on, lo.created_at) DESC, lo.lab_order_id DESC`);
  const result = patientId ? await statement.bind(patientId).all<LabOrderRow>() : await statement.all<LabOrderRow>();
  return result.results;
}
export async function findLabOrderRow(actor: LabOrderActor, id: string): Promise<LabOrderRow | null> {
  return actor.clinicDatabase.prepare(`SELECT ${columns} FROM lab_orders_v2 lo JOIN patients p ON p.patient_id = lo.patient_id WHERE lo.lab_order_id = ?`).bind(id).first<LabOrderRow>();
}
export async function patientAndComplaintExist(actor: LabOrderActor, patientId: string, chiefComplaintId: string): Promise<{ patient_number: string; patient_name: string } | null> {
  return (await actor.clinicDatabase.prepare(`SELECT p.patient_number, p.full_name AS patient_name FROM patients p JOIN chief_complaints cc ON cc.patient_id = p.patient_id WHERE p.patient_id = ? AND p.status = 'active' AND cc.chief_complaint_id = ? AND cc.status = 'open'`).bind(patientId, chiefComplaintId).first<{ patient_number: string; patient_name: string }>()) ?? null;
}
export async function activeLabSupplier(actor: LabOrderActor, supplierId: string): Promise<{ supplier_id: string; name: string } | null> {
  return actor.clinicDatabase.prepare(`SELECT supplier_id, name FROM suppliers WHERE supplier_id = ? AND active = 1 AND supplier_type IN ('lab', 'both')`).bind(supplierId).first<{ supplier_id: string; name: string }>();
}
export async function findLabOrderCommandReceipt(actor: LabOrderActor, commandScope: string, key: string): Promise<LabOrderCommandReceiptRow | null> {
  return actor.clinicDatabase.prepare(`SELECT request_fingerprint, response_json, status_code FROM clinic_command_receipts WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?`).bind(actor.clinicUserId, commandScope, key).first<LabOrderCommandReceiptRow>();
}
type Safety = { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string; timestamp: string; statusCode: 200 | 201; action: string; response: ClinicLabOrder };
function audit(actor: LabOrderActor, order: ClinicLabOrder, safety: Safety) {
  return actor.clinicDatabase.prepare(`INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'lab_order', ?, ?, ?, ?)`).bind(crypto.randomUUID(), actor.clinicUserId, safety.action, order.labOrderId, safety.requestId, JSON.stringify({ patientId: order.patientId, supplierId: order.supplierId, status: order.status }), safety.timestamp);
}
function receipt(actor: LabOrderActor, safety: Safety) {
  return actor.clinicDatabase.prepare(`INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ labOrder: safety.response }), safety.statusCode, safety.timestamp);
}
export async function insertLabOrder(actor: LabOrderActor, id: string, input: LabOrderCreateInput, labName: string, safety: Safety): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`INSERT INTO lab_orders_v2 (lab_order_id, patient_id, chief_complaint_id, supplier_id, lab_name_snapshot, lab_work_name, tooth_scope, shade, requested_on, sent_on, received_on, fitted_on, status, clinical_note, reception_note, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`).bind(id, input.patientId, input.chiefComplaintId, input.supplierId, labName, input.labWorkName, input.toothScope, input.shade, input.requestedOn, input.sentOn, input.receivedOn, input.fittedOn, input.status, input.note, safety.timestamp, safety.timestamp, actor.clinicUserId, actor.clinicUserId), audit(actor, safety.response, safety), receipt(actor, safety),
  ]);
}
export async function insertLabRequest(actor: LabOrderActor, id: string, input: { patientId: string; chiefComplaintId: string; labWorkName: string; toothScope: string | null; shade: string | null; clinicalNote: string | null }, requestedOn: string, safety: Safety): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`INSERT INTO lab_orders_v2 (lab_order_id, patient_id, chief_complaint_id, supplier_id, lab_name_snapshot, lab_work_name, tooth_scope, shade, requested_on, sent_on, received_on, fitted_on, status, clinical_note, reception_note, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?, NULL, NULL, NULL, 'pending_assignment', ?, NULL, ?, ?, ?, ?)`).bind(id, input.patientId, input.chiefComplaintId, input.labWorkName, input.toothScope, input.shade, requestedOn, input.clinicalNote, safety.timestamp, safety.timestamp, actor.clinicUserId, actor.clinicUserId), audit(actor, safety.response, safety), receipt(actor, safety),
  ]);
}
export async function assignLabOrder(actor: LabOrderActor, order: ClinicLabOrder, input: LabOrderAssignmentInput, labName: string, safety: Safety): Promise<boolean> {
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`UPDATE lab_orders_v2 SET supplier_id = ?, lab_name_snapshot = ?, lab_work_name = ?, tooth_scope = ?, shade = ?, sent_on = ?, reception_note = ?, status = 'sent', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE lab_order_id = ? AND status = 'pending_assignment' AND row_version = ?`).bind(input.supplierId, labName, input.labWorkName, input.toothScope, input.shade, input.sentOn, input.receptionNote, safety.timestamp, actor.clinicUserId, order.labOrderId, input.expectedRowVersion), audit(actor, safety.response, safety), receipt(actor, safety),
  ]);
  return result[0].meta.changes === 1;
}
export async function updateLabOrder(actor: LabOrderActor, order: ClinicLabOrder, input: LabOrderUpdateInput, safety: Safety): Promise<boolean> {
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`UPDATE lab_orders_v2 SET received_on = COALESCE(?, received_on), fitted_on = COALESCE(?, fitted_on), status = COALESCE(?, status), reception_note = COALESCE(?, reception_note), updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE lab_order_id = ? AND status != 'pending_assignment' AND row_version = ?`).bind(input.receivedOn ?? null, input.fittedOn ?? null, input.status ?? null, input.receptionNote ?? null, safety.timestamp, actor.clinicUserId, order.labOrderId, input.expectedRowVersion), audit(actor, safety.response, safety), receipt(actor, safety),
  ]);
  return result[0].meta.changes === 1;
}

/** Undoing dispatch returns the clinical request to reception. Supplier and dispatch facts must
 * not survive this transition, otherwise a later re-assignment can show the wrong laboratory. */
export async function unassignLabOrder(actor: LabOrderActor, order: ClinicLabOrder, input: LabOrderUpdateInput, safety: Safety): Promise<boolean> {
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`UPDATE lab_orders_v2 SET supplier_id = NULL, lab_name_snapshot = NULL, sent_on = NULL, received_on = NULL, fitted_on = NULL, status = 'pending_assignment', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE lab_order_id = ? AND status = 'sent' AND row_version = ?`).bind(safety.timestamp, actor.clinicUserId, order.labOrderId, input.expectedRowVersion), audit(actor, safety.response, safety), receipt(actor, safety),
  ]);
  return result[0].meta.changes === 1;
}
