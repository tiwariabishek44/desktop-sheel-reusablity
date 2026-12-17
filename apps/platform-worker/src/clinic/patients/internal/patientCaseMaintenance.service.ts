import type { TenantBoundEnv } from "../../../shared/env";
import { findActivePatientBranch } from "./patientCare.repository";
import { PatientCareError } from "./patientCare.service";
import type { PatientActor } from "./patientCareHttp";

export type WorkEntryMaintenanceInput = {
  patientId: string;
  expectedRowVersion: number;
  reason: string;
};

export type WorkEntryStageUpdateInput = {
  patientId: string;
  expectedRowVersion: number;
  stageName: string;
  price: number;
};

export type WorkEntryStageDeleteInput = {
  patientId: string;
  expectedRowVersion: number;
  reason?: string;
};

type CommandSafety = {
  commandScope: string;
  idempotencyKey: string;
  requestFingerprint: string;
  requestId: string;
};

type CaseScope = {
  patientId: string;
  caseId: string;
  branchId: string;
  expectedRowVersion: number;
  reason: string;
  requestId: string;
  command: CommandSafety;
};

type DeletionScope = CaseScope & {
  kind: "case" | "protocol" | "stage";
  protocolId?: string;
  stageId?: string;
};

type CaseRow = {
  patient_id: string;
  branch_id: string;
  chief_complaint: string;
  opened_on: string;
  status: "open" | "completed" | "closed";
  outcome_note: string | null;
  closed_on: string | null;
  row_version: number;
};

type ProtocolRow = {
  chief_complaint_id: string;
  chief_complaint_treatment_protocol_id: string;
  protocol_name: string;
  status: "active" | "completed" | "cancelled";
  row_version: number;
};

type StageRow = {
  chief_complaint_id: string;
  chief_complaint_treatment_protocol_id: string;
  chief_complaint_treatment_protocol_stage_id: string;
  stage_name: string;
  stage_order: number;
  price: number;
  status: "pending" | "done" | "cancelled";
  completed_on: string | null;
  completed_at: string | null;
  row_version: number;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function inputObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PatientCareError(422, "invalid_patient_input", "Maintenance details are required.");
  }
  return value as Record<string, unknown>;
}

function requiredUuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !uuidPattern.test(value)) {
    throw new PatientCareError(422, "invalid_patient_input", `${field} must be a valid identifier.`);
  }
  return value;
}

function expectedVersion(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) {
    throw new PatientCareError(422, "invalid_patient_input", "expectedRowVersion must be a positive integer.");
  }
  return value as number;
}

function reasonText(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 500) {
    throw new PatientCareError(422, "invalid_patient_input", "Provide a reason of 1 to 500 characters.");
  }
  return value.trim();
}

export function parseWorkEntryMaintenanceInput(value: unknown): WorkEntryMaintenanceInput {
  const input = inputObject(value);
  return {
    patientId: requiredUuid(input.patientId, "patientId"),
    expectedRowVersion: expectedVersion(input.expectedRowVersion),
    reason: reasonText(input.reason),
  };
}

export function parseWorkEntryStageUpdateInput(value: unknown): WorkEntryStageUpdateInput {
  const input = inputObject(value);
  const stageName = typeof input.stageName === "string" ? input.stageName.trim() : "";
  if (!stageName || stageName.length > 240 || /[\u0000-\u001f]/.test(stageName)) {
    throw new PatientCareError(422, "invalid_patient_input", "Stage name must be 1 to 240 characters.");
  }
  if (typeof input.price !== "number" || !Number.isSafeInteger(input.price) || input.price < 0 || input.price > 100_000_000) {
    throw new PatientCareError(422, "invalid_patient_input", "Stage price must be a whole NPR amount within the clinic limit.");
  }
  return {
    patientId: requiredUuid(input.patientId, "patientId"),
    expectedRowVersion: expectedVersion(input.expectedRowVersion),
    stageName,
    price: input.price,
  };
}

export function parseWorkEntryStageDeleteInput(value: unknown): WorkEntryStageDeleteInput {
  const input = inputObject(value);
  const reason = input.reason === undefined || input.reason === null || input.reason === ""
    ? undefined
    : reasonText(input.reason);
  return {
    patientId: requiredUuid(input.patientId, "patientId"),
    expectedRowVersion: expectedVersion(input.expectedRowVersion),
    ...(reason ? { reason } : {}),
  };
}

async function caseScope(actor: PatientActor, caseId: string, input: { patientId: string; expectedRowVersion: number; reason?: string }, safety: CommandSafety): Promise<CaseScope> {
  const branchId = await findActivePatientBranch(actor, input.patientId);
  if (!branchId) throw new PatientCareError(404, "patient_not_found", "Patient record not found.");
  const row = await actor.clinicDatabase.prepare(
    `SELECT patient_id, branch_id, chief_complaint, opened_on, status,
            outcome_note, closed_on, row_version
       FROM chief_complaints
      WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ?`,
  ).bind(caseId, input.patientId, branchId).first<CaseRow>();
  if (!row) throw new PatientCareError(404, "patient_not_found", "This case was not found for the patient.");
  return { patientId: input.patientId, caseId, branchId: row.branch_id, expectedRowVersion: input.expectedRowVersion, reason: input.reason ?? "", requestId: safety.requestId, command: safety };
}

function targetGuard(scope: DeletionScope): { sql: string; bindings: unknown[] } {
  if (scope.kind === "stage") {
    return {
      sql: `EXISTS (
        SELECT 1 FROM chief_complaint_treatment_protocol_stages stage
        JOIN chief_complaint_treatment_protocols protocol
          ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id
        JOIN chief_complaints complaint ON complaint.chief_complaint_id = protocol.chief_complaint_id
        WHERE stage.chief_complaint_treatment_protocol_stage_id = ?
          AND stage.chief_complaint_treatment_protocol_id = ?
          AND protocol.chief_complaint_id = ? AND complaint.patient_id = ?
          AND complaint.branch_id = ? AND stage.row_version = ?
      )`,
      bindings: [scope.stageId, scope.protocolId, scope.caseId, scope.patientId, scope.branchId, scope.expectedRowVersion],
    };
  }
  if (scope.kind === "protocol") {
    return {
      sql: `EXISTS (
        SELECT 1 FROM chief_complaint_treatment_protocols protocol
        JOIN chief_complaints complaint ON complaint.chief_complaint_id = protocol.chief_complaint_id
        WHERE protocol.chief_complaint_treatment_protocol_id = ?
          AND protocol.chief_complaint_id = ? AND complaint.patient_id = ?
          AND complaint.branch_id = ? AND protocol.row_version = ?
      )`,
      bindings: [scope.protocolId, scope.caseId, scope.patientId, scope.branchId, scope.expectedRowVersion],
    };
  }
  return {
    sql: `EXISTS (
      SELECT 1 FROM chief_complaints complaint
       WHERE complaint.chief_complaint_id = ? AND complaint.patient_id = ?
         AND complaint.branch_id = ? AND complaint.row_version = ?
    )`,
    bindings: [scope.caseId, scope.patientId, scope.branchId, scope.expectedRowVersion],
  };
}

function scopeSelector(scope: DeletionScope, alias = "ledger"): { sql: string; bindings: unknown[] } {
  if (scope.kind === "stage") return { sql: `${alias}.source_stage_id = ?`, bindings: [scope.stageId] };
  if (scope.kind === "protocol") return { sql: `${alias}.source_protocol_id = ?`, bindings: [scope.protocolId] };
  return { sql: `${alias}.source_case_id = ?`, bindings: [scope.caseId] };
}

function guardPrepared(actor: PatientActor, scope: DeletionScope) {
  if (scope.kind === "stage") {
    return actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocol_stages SET row_version = row_version
        WHERE chief_complaint_treatment_protocol_stage_id = ? AND chief_complaint_treatment_protocol_id = ? AND row_version = ?
          AND EXISTS (SELECT 1 FROM chief_complaint_treatment_protocols protocol JOIN chief_complaints complaint ON complaint.chief_complaint_id = protocol.chief_complaint_id
            WHERE protocol.chief_complaint_treatment_protocol_id = ? AND protocol.chief_complaint_id = ? AND complaint.patient_id = ? AND complaint.branch_id = ?)`
    ).bind(scope.stageId, scope.protocolId, scope.expectedRowVersion, scope.protocolId, scope.caseId, scope.patientId, scope.branchId);
  }
  if (scope.kind === "protocol") {
    return actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocols SET row_version = row_version
        WHERE chief_complaint_treatment_protocol_id = ? AND chief_complaint_id = ? AND row_version = ?
          AND EXISTS (SELECT 1 FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ?)`
    ).bind(scope.protocolId, scope.caseId, scope.expectedRowVersion, scope.caseId, scope.patientId, scope.branchId);
  }
  return actor.clinicDatabase.prepare(
    "UPDATE chief_complaints SET row_version = row_version WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ? AND row_version = ?",
  ).bind(scope.caseId, scope.patientId, scope.branchId, scope.expectedRowVersion);
}

function historyInsert(actor: PatientActor, scope: DeletionScope, spec: {
  entityType: string;
  from: string;
  entityId: string;
  protocolId?: string;
  stageId?: string;
  ledgerId?: string;
  snapshot: string;
  where: string;
  whereBindings: unknown[];
}) {
  const guard = targetGuard(scope);
  return actor.clinicDatabase.prepare(
    `INSERT INTO patient_case_maintenance_history (
       change_id, patient_id, chief_complaint_id, entity_id, protocol_id,
       stage_id, ledger_entry_id, entity_type, action, before_snapshot_json,
       after_snapshot_json, reason, changed_by_clinic_user_id, request_id, changed_at
     ) SELECT lower(hex(randomblob(16))), ?, ?, ${spec.entityId}, ${spec.protocolId ?? "NULL"},
              ${spec.stageId ?? "NULL"}, ${spec.ledgerId ?? "NULL"}, '${spec.entityType}', 'deleted',
              ${spec.snapshot}, NULL, ?, ?, ?, ?
        FROM ${spec.from} WHERE ${spec.where} AND ${guard.sql}`,
  ).bind(
    scope.patientId, scope.caseId, scope.reason, actor.clinicUserId, scope.requestId,
    new Date().toISOString(), ...spec.whereBindings, ...guard.bindings,
  );
}

function historyStatements(actor: PatientActor, scope: DeletionScope) {
  const caseWhere = "complaint.chief_complaint_id = ?";
  const caseBindings = [scope.caseId];
  const protocolWhere = scope.kind === "protocol"
    ? "protocol.chief_complaint_treatment_protocol_id = ? AND protocol.chief_complaint_id = ?"
    : "protocol.chief_complaint_id = ?";
  const protocolBindings = scope.kind === "protocol" ? [scope.protocolId, scope.caseId] : [scope.caseId];
  const stageWhere = scope.kind === "stage"
    ? "stage.chief_complaint_treatment_protocol_stage_id = ? AND stage.chief_complaint_treatment_protocol_id = ?"
    : scope.kind === "protocol"
      ? "stage.chief_complaint_treatment_protocol_id = ?"
      : "protocol.chief_complaint_id = ?";
  const stageBindings = scope.kind === "stage" ? [scope.stageId, scope.protocolId] : [scope.kind === "protocol" ? scope.protocolId : scope.caseId];
  const protocolFilter = scope.kind === "protocol"
    ? "session.chief_complaint_treatment_protocol_id = ?"
    : "session.chief_complaint_treatment_protocol_id IN (SELECT protocol.chief_complaint_treatment_protocol_id FROM chief_complaint_treatment_protocols protocol WHERE protocol.chief_complaint_id = ?)";
  const protocolFilterBindings = [scope.kind === "protocol" ? scope.protocolId : scope.caseId];
  const statements = [];

  if (scope.kind === "case") {
    statements.push(historyInsert(actor, scope, { entityType: "case", from: "chief_complaints complaint", entityId: "complaint.chief_complaint_id", snapshot: "json_object('chiefComplaint', complaint.chief_complaint, 'openedOn', complaint.opened_on, 'status', complaint.status, 'outcomeNote', complaint.outcome_note, 'closedOn', complaint.closed_on, 'rowVersion', complaint.row_version)", where: caseWhere, whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "case_doctor", from: "chief_complaint_case_doctors doctor", entityId: "doctor.staff_id", snapshot: "json_object('staffId', doctor.staff_id, 'createdAt', doctor.created_at)", where: "doctor.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "patient_note", from: "patient_notes note", entityId: "note.patient_note_id", snapshot: "json_object('noteId', note.patient_note_id, 'noteType', note.note_type, 'noteDate', note.note_date, 'status', note.status)", where: "note.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "prescription", from: "prescriptions prescription", entityId: "prescription.prescription_id", snapshot: "json_object('prescriptionId', prescription.prescription_id, 'prescribedOn', prescription.prescribed_on, 'status', prescription.status, 'itemCount', (SELECT COUNT(*) FROM prescription_items item WHERE item.prescription_id = prescription.prescription_id))", where: "prescription.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "follow_up", from: "follow_ups followup", entityId: "followup.follow_up_id", snapshot: "json_object('followUpId', followup.follow_up_id, 'dueOn', followup.due_on, 'status', followup.status)", where: "followup.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "follow_up_contact", from: "follow_up_contact_events event JOIN follow_ups followup ON followup.follow_up_id = event.follow_up_id", entityId: "event.follow_up_contact_event_id", snapshot: "json_object('eventId', event.follow_up_contact_event_id, 'eventType', event.event_type, 'eventAt', event.event_at)", where: "followup.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "lab_order", from: "lab_orders lab", entityId: "lab.lab_order_id", snapshot: "json_object('labOrderId', lab.lab_order_id, 'status', lab.status, 'workName', lab.lab_work_name)", where: "lab.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "lab_order", from: "lab_orders_v2 lab", entityId: "lab.lab_order_id", snapshot: "json_object('labOrderId', lab.lab_order_id, 'status', lab.status, 'workName', lab.lab_work_name)", where: "lab.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "periodontal_entry", from: "periodontal_chart_entries entry", entityId: "entry.periodontal_chart_entry_id", snapshot: "json_object('entryId', entry.periodontal_chart_entry_id, 'toothCode', entry.tooth_code, 'siteCode', entry.site_code, 'recordedOn', entry.recorded_on)", where: "entry.chief_complaint_id = ?", whereBindings: caseBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "media_asset", from: "patient_media_assets media", entityId: "media.media_asset_id", snapshot: "json_object('mediaAssetId', media.media_asset_id, 'assetType', media.asset_type, 'capturedOn', media.captured_on, 'status', media.status)", where: "media.chief_complaint_id = ?", whereBindings: caseBindings }));
  }

  if (scope.kind !== "stage") {
    statements.push(historyInsert(actor, scope, { entityType: "protocol", from: "chief_complaint_treatment_protocols protocol", entityId: "protocol.chief_complaint_treatment_protocol_id", protocolId: "protocol.chief_complaint_treatment_protocol_id", snapshot: "json_object('protocolName', protocol.protocol_name, 'status', protocol.status, 'rowVersion', protocol.row_version)", where: protocolWhere, whereBindings: protocolBindings }));
  }
  statements.push(historyInsert(actor, scope, { entityType: "stage", from: "chief_complaint_treatment_protocol_stages stage JOIN chief_complaint_treatment_protocols protocol ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id", entityId: "stage.chief_complaint_treatment_protocol_stage_id", protocolId: "stage.chief_complaint_treatment_protocol_id", stageId: "stage.chief_complaint_treatment_protocol_stage_id", snapshot: "json_object('stageName', stage.stage_name, 'stageOrder', stage.stage_order, 'price', stage.price, 'status', stage.status, 'completedOn', stage.completed_on, 'completedAt', stage.completed_at, 'rowVersion', stage.row_version, 'doctorStaffIds', COALESCE((SELECT json_group_array(doctor.staff_id) FROM chief_complaint_treatment_protocol_stage_completed_doctors doctor WHERE doctor.chief_complaint_treatment_protocol_stage_id = stage.chief_complaint_treatment_protocol_stage_id), json('[]')))", where: stageWhere, whereBindings: stageBindings }));
  statements.push(historyInsert(actor, scope, { entityType: "stage_doctor", from: "chief_complaint_treatment_protocol_stage_completed_doctors doctor JOIN chief_complaint_treatment_protocol_stages stage ON stage.chief_complaint_treatment_protocol_stage_id = doctor.chief_complaint_treatment_protocol_stage_id JOIN chief_complaint_treatment_protocols protocol ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id", entityId: "stage.chief_complaint_treatment_protocol_stage_id || ':' || doctor.staff_id", protocolId: "stage.chief_complaint_treatment_protocol_id", stageId: "stage.chief_complaint_treatment_protocol_stage_id", snapshot: "json_object('stageId', stage.chief_complaint_treatment_protocol_stage_id, 'staffId', doctor.staff_id, 'recordedAt', doctor.recorded_at)", where: stageWhere, whereBindings: stageBindings }));

  const ledger = scopeSelector(scope);
  statements.push(historyInsert(actor, scope, { entityType: "charge", from: "patient_ledger_entries ledger", entityId: "ledger.patient_ledger_entry_id", protocolId: "ledger.source_protocol_id", stageId: "ledger.source_stage_id", ledgerId: "ledger.patient_ledger_entry_id", snapshot: "json_object('entryDate', ledger.entry_date, 'recordedAt', ledger.recorded_at, 'entryType', ledger.entry_type, 'status', ledger.status, 'amount', ledger.amount, 'discountAmount', ledger.discount_amount, 'label', ledger.for_label, 'adjustmentAmount', ledger.adjustment_amount, 'reversesEntryId', ledger.reverses_entry_id, 'supersedesEntryId', ledger.supersedes_entry_id)", where: `ledger.patient_ledger_entry_id IN (WITH RECURSIVE doomed(patient_ledger_entry_id) AS (SELECT root.patient_ledger_entry_id FROM patient_ledger_entries root WHERE root.patient_id = ? AND root.entry_type = 'charge' AND ${ledger.sql} UNION SELECT child.patient_ledger_entry_id FROM patient_ledger_entries child JOIN doomed parent ON child.reverses_entry_id = parent.patient_ledger_entry_id OR child.supersedes_entry_id = parent.patient_ledger_entry_id) SELECT patient_ledger_entry_id FROM doomed)`, whereBindings: [scope.patientId, ...ledger.bindings] }));

  if (scope.kind !== "stage") {
    statements.push(historyInsert(actor, scope, { entityType: "canal_session", from: "canal_measurement_sessions session", entityId: "session.canal_measurement_session_id", protocolId: "session.chief_complaint_treatment_protocol_id", snapshot: "json_object('sessionId', session.canal_measurement_session_id, 'recordedOn', session.recorded_on, 'recordCount', (SELECT COUNT(*) FROM canal_measurement_records record WHERE record.canal_measurement_session_id = session.canal_measurement_session_id))", where: protocolFilter, whereBindings: protocolFilterBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "canal_record", from: "canal_measurement_records record JOIN canal_measurement_sessions session ON session.canal_measurement_session_id = record.canal_measurement_session_id", entityId: "record.canal_measurement_record_id", protocolId: "session.chief_complaint_treatment_protocol_id", snapshot: "json_object('recordId', record.canal_measurement_record_id, 'sessionId', record.canal_measurement_session_id, 'canalLabel', record.canal_label)", where: protocolFilter, whereBindings: protocolFilterBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "canal_session", from: "canal_measurement_sessions_v2 session", entityId: "session.canal_measurement_session_id", protocolId: "session.chief_complaint_treatment_protocol_id", snapshot: "json_object('sessionId', session.canal_measurement_session_id, 'recordedOn', session.recorded_on, 'recordCount', (SELECT COUNT(*) FROM canal_measurement_records_v2 record WHERE record.canal_measurement_session_id = session.canal_measurement_session_id))", where: protocolFilter, whereBindings: protocolFilterBindings }));
    statements.push(historyInsert(actor, scope, { entityType: "canal_record", from: "canal_measurement_records_v2 record JOIN canal_measurement_sessions_v2 session ON session.canal_measurement_session_id = record.canal_measurement_session_id", entityId: "record.canal_measurement_record_id", protocolId: "session.chief_complaint_treatment_protocol_id", snapshot: "json_object('recordId', record.canal_measurement_record_id, 'sessionId', record.canal_measurement_session_id, 'canalLabel', record.canal_label)", where: protocolFilter, whereBindings: protocolFilterBindings }));
  }
  return statements;
}

async function assertScopeChargesAreLinked(actor: PatientActor, scope: DeletionScope): Promise<void> {
  const targetPredicate = scope.kind === "stage"
    ? "stage.chief_complaint_treatment_protocol_stage_id = ? AND protocol.chief_complaint_treatment_protocol_id = ?"
    : scope.kind === "protocol"
      ? "protocol.chief_complaint_treatment_protocol_id = ?"
      : "1 = 1";
  const targetBindings = scope.kind === "stage"
    ? [scope.stageId, scope.protocolId]
    : scope.kind === "protocol" ? [scope.protocolId] : [];
  const missingLink = await actor.clinicDatabase.prepare(
    `SELECT stage.chief_complaint_treatment_protocol_stage_id
       FROM chief_complaint_treatment_protocol_stages stage
       JOIN chief_complaint_treatment_protocols protocol
         ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id
       JOIN chief_complaints complaint ON complaint.chief_complaint_id = protocol.chief_complaint_id
      WHERE complaint.patient_id = ? AND complaint.chief_complaint_id = ?
        AND stage.status = 'done' AND ${targetPredicate}
        AND NOT EXISTS (
          SELECT 1 FROM patient_ledger_entries ledger
           WHERE ledger.patient_id = complaint.patient_id AND ledger.entry_type = 'charge'
             AND ledger.source_case_id = complaint.chief_complaint_id
             AND ledger.source_protocol_id = protocol.chief_complaint_treatment_protocol_id
             AND ledger.source_stage_id = stage.chief_complaint_treatment_protocol_stage_id
        )
      LIMIT 1`,
  ).bind(scope.patientId, scope.caseId, ...targetBindings).first<{ chief_complaint_treatment_protocol_stage_id: string }>();
  if (missingLink) {
    throw new PatientCareError(409, "patient_conflict", "This action is unavailable because a completed stage has no linked ledger charge. Only ID-linked records can be removed.");
  }
}

function deleteLedgerScope(actor: PatientActor, scope: DeletionScope, timestamp: string) {
  const selector = scopeSelector(scope);
  const guard = targetGuard(scope);
  const rootWhere = `ledger.patient_id = ? AND ledger.entry_type = 'charge' AND ${selector.sql}`;
  const bindings = [scope.patientId, ...selector.bindings];
  const cte = `WITH RECURSIVE doomed(patient_ledger_entry_id) AS (
    SELECT ledger.patient_ledger_entry_id FROM patient_ledger_entries ledger WHERE ${rootWhere}
    UNION
    SELECT child.patient_ledger_entry_id FROM patient_ledger_entries child
      JOIN doomed parent ON child.reverses_entry_id = parent.patient_ledger_entry_id OR child.supersedes_entry_id = parent.patient_ledger_entry_id
  ) `;
  return [
    actor.clinicDatabase.prepare(
      `${cte}INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version)
       SELECT ?, COALESCE(SUM(CASE entry_type
           WHEN 'charge' THEN amount
           WHEN 'payment' THEN CASE WHEN status = 'voided' THEN 0 ELSE -(amount + discount_amount) END
           ELSE 0 END + COALESCE(adjustment_amount, 0)), 0),
         (SELECT patient_ledger_entry_id FROM patient_ledger_entries
           WHERE patient_id = ? AND patient_ledger_entry_id NOT IN (SELECT patient_ledger_entry_id FROM doomed)
           ORDER BY entry_date DESC, recorded_at DESC, patient_ledger_entry_id DESC LIMIT 1),
         ?, 1
        FROM patient_ledger_entries
       WHERE patient_id = ? AND patient_ledger_entry_id NOT IN (SELECT patient_ledger_entry_id FROM doomed)
         AND ${guard.sql}
       HAVING COUNT(*) > 0
       ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount,
         last_ledger_entry_id = excluded.last_ledger_entry_id, updated_at = excluded.updated_at,
         row_version = patient_account_balances.row_version + 1
       `,
    ).bind(...bindings, scope.patientId, scope.patientId, timestamp, scope.patientId, ...guard.bindings),
    actor.clinicDatabase.prepare(
      `${cte}DELETE FROM patient_account_balances WHERE patient_id = ?
         AND NOT EXISTS (SELECT 1 FROM patient_ledger_entries WHERE patient_id = ? AND patient_ledger_entry_id NOT IN (SELECT patient_ledger_entry_id FROM doomed))
         AND ${guard.sql}`,
    ).bind(...bindings, scope.patientId, scope.patientId, ...guard.bindings),
    actor.clinicDatabase.prepare(
      `${cte}DELETE FROM patient_ledger_entries WHERE patient_ledger_entry_id IN (SELECT patient_ledger_entry_id FROM doomed)
         AND ${guard.sql}`,
    ).bind(...bindings, ...guard.bindings),
  ];
}

function insertAudit(actor: PatientActor, scope: DeletionScope, action: string, recordType: string, recordId: string, timestamp: string) {
  const guard = targetGuard(scope);
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard.sql}`,
  ).bind(crypto.randomUUID(), actor.clinicUserId, action, recordType, recordId, scope.requestId,
    JSON.stringify({ patientId: scope.patientId, chiefComplaintId: scope.caseId, protocolId: scope.protocolId ?? null, stageId: scope.stageId ?? null, reason: scope.reason }), timestamp,
    ...guard.bindings);
}

function deleteClinicalRows(actor: PatientActor, scope: DeletionScope) {
  const guard = targetGuard(scope);
  const gated = (sql: string, bindings: unknown[]) => actor.clinicDatabase.prepare(`${sql} AND ${guard.sql}`).bind(...bindings, ...guard.bindings);
  const statements = [];
  if (scope.kind === "case") {
    statements.push(gated("DELETE FROM patient_notes WHERE chief_complaint_id = ?", [scope.caseId]));
    statements.push(gated("DELETE FROM prescription_items WHERE prescription_id IN (SELECT prescription_id FROM prescriptions WHERE chief_complaint_id = ?)", [scope.caseId]));
    statements.push(gated("DELETE FROM prescriptions WHERE chief_complaint_id = ?", [scope.caseId]));
    statements.push(gated("DELETE FROM follow_up_contact_events WHERE follow_up_id IN (SELECT follow_up_id FROM follow_ups WHERE chief_complaint_id = ?)", [scope.caseId]));
    statements.push(gated("DELETE FROM follow_ups WHERE chief_complaint_id = ?", [scope.caseId]));
    statements.push(gated("DELETE FROM lab_orders WHERE chief_complaint_id = ?", [scope.caseId]));
    statements.push(gated("DELETE FROM lab_orders_v2 WHERE chief_complaint_id = ?", [scope.caseId]));
    statements.push(gated("DELETE FROM periodontal_chart_entries WHERE chief_complaint_id = ?", [scope.caseId]));
  }
  if (scope.kind !== "stage") {
    const protocolPredicate = scope.kind === "protocol" ? "chief_complaint_treatment_protocol_id = ?" : "chief_complaint_treatment_protocol_id IN (SELECT chief_complaint_treatment_protocol_id FROM chief_complaint_treatment_protocols WHERE chief_complaint_id = ?)";
    const protocolId = scope.kind === "protocol" ? scope.protocolId : scope.caseId;
    statements.push(gated(`DELETE FROM canal_measurement_records WHERE canal_measurement_session_id IN (SELECT canal_measurement_session_id FROM canal_measurement_sessions WHERE ${protocolPredicate})`, [protocolId]));
    statements.push(gated(`DELETE FROM canal_measurement_sessions WHERE ${protocolPredicate}`, [protocolId]));
    statements.push(gated(`DELETE FROM canal_measurement_records_v2 WHERE canal_measurement_session_id IN (SELECT canal_measurement_session_id FROM canal_measurement_sessions_v2 WHERE ${protocolPredicate})`, [protocolId]));
    statements.push(gated(`DELETE FROM canal_measurement_sessions_v2 WHERE ${protocolPredicate}`, [protocolId]));
    statements.push(gated(`DELETE FROM chief_complaint_treatment_protocol_stage_completed_doctors WHERE chief_complaint_treatment_protocol_stage_id IN (SELECT chief_complaint_treatment_protocol_stage_id FROM chief_complaint_treatment_protocol_stages WHERE ${protocolPredicate})`, [protocolId]));
    statements.push(gated(`DELETE FROM chief_complaint_treatment_protocol_stages WHERE ${protocolPredicate}`, [protocolId]));
    statements.push(gated(`DELETE FROM chief_complaint_treatment_protocols WHERE ${scope.kind === "protocol" ? "chief_complaint_treatment_protocol_id = ? AND chief_complaint_id = ?" : "chief_complaint_id = ?"}`,
      scope.kind === "protocol" ? [scope.protocolId, scope.caseId] : [scope.caseId]));
  } else {
    statements.push(gated("DELETE FROM chief_complaint_treatment_protocol_stage_completed_doctors WHERE chief_complaint_treatment_protocol_stage_id = ?", [scope.stageId]));
    statements.push(gated("DELETE FROM chief_complaint_treatment_protocol_stages WHERE chief_complaint_treatment_protocol_stage_id = ? AND chief_complaint_treatment_protocol_id = ?", [scope.stageId, scope.protocolId]));
  }
  if (scope.kind === "case") statements.push(gated("DELETE FROM chief_complaint_case_doctors WHERE chief_complaint_id = ?", [scope.caseId]));
  return statements;
}

function commandReceipt(actor: PatientActor, scope: DeletionScope, response: unknown, statusCode: number, timestamp: string) {
  const guard = targetGuard(scope);
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
     SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (
       SELECT 1 FROM patient_case_maintenance_history WHERE request_id = ? AND chief_complaint_id = ? AND action = 'deleted'
     )`,
  ).bind(actor.clinicUserId, scope.command.commandScope, scope.command.idempotencyKey, scope.command.requestFingerprint,
    JSON.stringify(response), statusCode, timestamp, scope.requestId, scope.caseId);
}

async function deleteScope(actor: PatientActor, scope: DeletionScope): Promise<{ deleted: true; patientId: string; chiefComplaintId: string }> {
  await assertScopeChargesAreLinked(actor, scope);
  const timestamp = new Date().toISOString();
  const response = { deleted: true as const, patientId: scope.patientId, chiefComplaintId: scope.caseId };
  const statements = [
    guardPrepared(actor, scope),
    ...historyStatements(actor, scope),
    insertAudit(actor, scope,
      scope.kind === "stage" ? "patient_case_stage_deleted" : scope.kind === "protocol" ? "patient_case_protocol_deleted" : "patient_case_deleted",
      scope.kind === "stage" ? "chief_complaint_treatment_protocol_stage" : scope.kind === "protocol" ? "chief_complaint_treatment_protocol" : "chief_complaint",
      scope.stageId ?? scope.protocolId ?? scope.caseId, timestamp),
    ...deleteLedgerScope(actor, scope, timestamp),
    ...deleteClinicalRows(actor, scope),
  ];
  if (scope.kind === "case") {
    statements.push(actor.clinicDatabase.prepare(
      `INSERT INTO patient_case_media_cleanup_jobs (
         cleanup_job_id, patient_id, chief_complaint_id, media_asset_id, object_key,
         preview_object_key, status, attempts, created_by_clinic_user_id, request_id, created_at, updated_at
       ) SELECT lower(hex(randomblob(16))), patient_id, chief_complaint_id, media_asset_id, object_key,
                preview_object_key, 'pending', 0, ?, ?, ?, ?
           FROM patient_media_assets WHERE chief_complaint_id = ?
             AND ${targetGuard(scope).sql}`,
    ).bind(actor.clinicUserId, scope.requestId, timestamp, timestamp, scope.caseId, ...targetGuard(scope).bindings));
    statements.push(actor.clinicDatabase.prepare(
      `UPDATE patient_media_assets SET chief_complaint_id = NULL, status = 'cleanup_pending', updated_at = ?, row_version = row_version + 1
        WHERE chief_complaint_id = ? AND ${targetGuard(scope).sql}`,
    ).bind(timestamp, scope.caseId, ...targetGuard(scope).bindings));
    statements.push(actor.clinicDatabase.prepare(
      `DELETE FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ? AND row_version = ?`,
    ).bind(scope.caseId, scope.patientId, scope.branchId, scope.expectedRowVersion));
  }
  statements.push(commandReceipt(actor, scope, response, 200, timestamp));
  const results = await actor.clinicDatabase.batch(statements);
  const guardIndex = 0;
  if ((results[guardIndex]?.meta.changes ?? 0) !== 1) {
    throw new PatientCareError(409, "patient_conflict", "This record changed elsewhere. Refresh it before deleting.");
  }
  return response;
}

export async function updatePendingWorkEntryStage(
  actor: PatientActor,
  caseId: string,
  protocolId: string,
  stageId: string,
  input: WorkEntryStageUpdateInput,
  safety: CommandSafety,
) {
  const scope = await caseScope(actor, caseId, input, safety);
  const stage = await actor.clinicDatabase.prepare(
    `SELECT stage.chief_complaint_treatment_protocol_id, stage.stage_name, stage.stage_order,
            stage.price, stage.status, stage.completed_on, stage.completed_at, stage.row_version
       FROM chief_complaint_treatment_protocol_stages stage
       JOIN chief_complaint_treatment_protocols protocol ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id
      WHERE stage.chief_complaint_treatment_protocol_stage_id = ?
        AND stage.chief_complaint_treatment_protocol_id = ? AND protocol.chief_complaint_id = ?`,
  ).bind(stageId, protocolId, caseId).first<StageRow>();
  if (!stage) throw new PatientCareError(404, "patient_not_found", "Treatment stage not found in this case.");
  if (stage.status !== "pending") throw new PatientCareError(409, "patient_conflict", "Only a pending stage can be edited.");
  if (stage.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This stage changed elsewhere. Refresh it before editing.");
  if (stage.stage_name === input.stageName && stage.price === input.price) {
    throw new PatientCareError(422, "invalid_patient_input", "Change the stage name or price before saving.");
  }
  const timestamp = new Date().toISOString();
  const guard = `EXISTS (SELECT 1 FROM chief_complaint_treatment_protocol_stages stage
    JOIN chief_complaint_treatment_protocols protocol ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id
    JOIN chief_complaints complaint ON complaint.chief_complaint_id = protocol.chief_complaint_id
    WHERE stage.chief_complaint_treatment_protocol_stage_id = ? AND protocol.chief_complaint_treatment_protocol_id = ?
      AND protocol.chief_complaint_id = ? AND complaint.patient_id = ? AND complaint.branch_id = ?
      AND stage.row_version = ? AND stage.status = 'pending')`;
  const guardBindings = [stageId, protocolId, caseId, input.patientId, scope.branchId, input.expectedRowVersion];
  const update = actor.clinicDatabase.prepare(
    `UPDATE chief_complaint_treatment_protocol_stages
        SET stage_name = ?, price = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
      WHERE chief_complaint_treatment_protocol_stage_id = ? AND chief_complaint_treatment_protocol_id = ?
        AND status = 'pending' AND row_version = ? AND ${guard}`,
  ).bind(input.stageName, input.price, timestamp, actor.clinicUserId, stageId, protocolId, input.expectedRowVersion, ...guardBindings);
  const receipt = actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
     SELECT ?, ?, ?, ?, ?, 200, ? WHERE changes() = 1`,
  ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
    JSON.stringify({ chiefComplaintId: caseId, patientProtocolId: protocolId, stageId, stageName: input.stageName, price: input.price, rowVersion: input.expectedRowVersion + 1 }),
    timestamp);
  const results = await actor.clinicDatabase.batch([update, receipt]);
  if ((results[0]?.meta.changes ?? 0) !== 1) throw new PatientCareError(409, "patient_conflict", "This stage changed elsewhere. Refresh it before editing.");
  return { chiefComplaintId: caseId, patientProtocolId: protocolId, stageId, stageName: input.stageName, price: input.price, rowVersion: input.expectedRowVersion + 1 };
}

export async function deleteWorkEntryStage(actor: PatientActor, caseId: string, protocolId: string, stageId: string, input: WorkEntryStageDeleteInput, safety: CommandSafety) {
  const caseInfo = await caseScope(actor, caseId, input, safety);
  const stage = await actor.clinicDatabase.prepare(
    `SELECT stage.status, stage.row_version FROM chief_complaint_treatment_protocol_stages stage
       JOIN chief_complaint_treatment_protocols protocol ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id
      WHERE stage.chief_complaint_treatment_protocol_stage_id = ? AND protocol.chief_complaint_treatment_protocol_id = ? AND protocol.chief_complaint_id = ?`,
  ).bind(stageId, protocolId, caseId).first<{ status: StageRow["status"]; row_version: number }>();
  if (!stage) throw new PatientCareError(404, "patient_not_found", "Treatment stage not found in this case.");
  if (stage.status === "cancelled") throw new PatientCareError(409, "patient_conflict", "This stage was already cancelled and cannot be deleted again.");
  if (stage.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This stage changed elsewhere. Refresh it before deleting.");
  if (stage.status === "pending") {
    const scope: DeletionScope = { ...caseInfo, kind: "stage", protocolId, stageId };
    const guard = targetGuard(scope);
    const statements = [
      guardPrepared(actor, scope),
      actor.clinicDatabase.prepare(
        `DELETE FROM chief_complaint_treatment_protocol_stage_completed_doctors
          WHERE chief_complaint_treatment_protocol_stage_id = ? AND ${guard.sql}`,
      ).bind(stageId, ...guard.bindings),
      actor.clinicDatabase.prepare(
        `DELETE FROM chief_complaint_treatment_protocol_stages
          WHERE chief_complaint_treatment_protocol_stage_id = ? AND chief_complaint_treatment_protocol_id = ?
            AND status = 'pending' AND ${guard.sql}`,
      ).bind(stageId, protocolId, ...guard.bindings),
      actor.clinicDatabase.prepare(
        `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
         SELECT ?, ?, ?, ?, ?, 200, ? WHERE changes() = 1`,
      ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
        JSON.stringify({ deleted: true, patientId: input.patientId, chiefComplaintId: caseId }), new Date().toISOString()),
    ];
    const results = await actor.clinicDatabase.batch(statements);
    if ((results[2]?.meta.changes ?? 0) !== 1) {
      throw new PatientCareError(409, "patient_conflict", "This pending stage changed elsewhere. Refresh it before deleting.");
    }
    return { deleted: true as const, patientId: input.patientId, chiefComplaintId: caseId };
  }
  if (!input.reason) throw new PatientCareError(422, "invalid_patient_input", "Provide a reason to delete a completed stage.");
  return deleteScope(actor, { ...caseInfo, reason: input.reason, kind: "stage", protocolId, stageId });
}

export async function deleteWorkEntryProtocol(actor: PatientActor, caseId: string, protocolId: string, input: WorkEntryMaintenanceInput, safety: CommandSafety) {
  const caseInfo = await caseScope(actor, caseId, input, safety);
  const protocol = await actor.clinicDatabase.prepare(
    `SELECT protocol.status, protocol.row_version FROM chief_complaint_treatment_protocols protocol
      WHERE protocol.chief_complaint_treatment_protocol_id = ? AND protocol.chief_complaint_id = ?`,
  ).bind(protocolId, caseId).first<{ status: ProtocolRow["status"]; row_version: number }>();
  if (!protocol) throw new PatientCareError(404, "patient_not_found", "Treatment protocol not found in this case.");
  if (protocol.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This treatment protocol changed elsewhere. Refresh it before deleting.");
  return deleteScope(actor, { ...caseInfo, kind: "protocol", protocolId, expectedRowVersion: input.expectedRowVersion });
}

export async function deleteWorkEntryCase(actor: PatientActor, env: TenantBoundEnv, caseId: string, input: WorkEntryMaintenanceInput, safety: CommandSafety) {
  const caseInfo = await caseScope(actor, caseId, input, safety);
  const result = await deleteScope(actor, { ...caseInfo, kind: "case" });
  await drainPatientCaseMediaCleanupJobs(actor, env, input.patientId);
  return result;
}

/** Retries the durable R2 outbox created by case removal; deleting an object is idempotent. */
export async function drainPatientCaseMediaCleanupJobs(actor: PatientActor, env: TenantBoundEnv, patientId: string): Promise<{ pendingCount: number }> {
  const jobs = await actor.clinicDatabase.prepare(
    `SELECT cleanup_job_id, media_asset_id, object_key, preview_object_key
       FROM patient_case_media_cleanup_jobs WHERE patient_id = ? AND status = 'pending'
      ORDER BY created_at, cleanup_job_id LIMIT 25`,
  ).bind(patientId).all<{ cleanup_job_id: string; media_asset_id: string; object_key: string; preview_object_key: string | null }>();
  for (const job of jobs.results) {
    try {
      await env.PRIVATE_BUCKET.delete(job.object_key);
      if (job.preview_object_key) await env.PRIVATE_BUCKET.delete(job.preview_object_key);
      await actor.clinicDatabase.batch([
        actor.clinicDatabase.prepare("UPDATE patient_media_assets SET replaces_media_asset_id = NULL WHERE replaces_media_asset_id = ?").bind(job.media_asset_id),
        actor.clinicDatabase.prepare("DELETE FROM patient_media_assets WHERE media_asset_id = ? AND status = 'cleanup_pending'").bind(job.media_asset_id),
        actor.clinicDatabase.prepare("UPDATE patient_case_media_cleanup_jobs SET status = 'complete', attempts = attempts + 1, last_error_code = NULL, updated_at = ? WHERE cleanup_job_id = ? AND status = 'pending'").bind(new Date().toISOString(), job.cleanup_job_id),
      ]);
    } catch {
      try {
        await actor.clinicDatabase.prepare(
          "UPDATE patient_case_media_cleanup_jobs SET attempts = attempts + 1, last_error_code = 'r2_delete_failed', updated_at = ? WHERE cleanup_job_id = ? AND status = 'pending'",
        ).bind(new Date().toISOString(), job.cleanup_job_id).run();
      } catch { /* The outbox row remains pending and will be retried on the next media request. */ }
    }
  }
  const row = await actor.clinicDatabase.prepare(
    "SELECT COUNT(*) AS pending_count FROM patient_case_media_cleanup_jobs WHERE patient_id = ? AND status = 'pending'",
  ).bind(patientId).first<{ pending_count: number }>();
  return { pendingCount: row?.pending_count ?? 0 };
}
