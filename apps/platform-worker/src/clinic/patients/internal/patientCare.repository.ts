import type {
  AllergyRow,
  ClinicPatientNumberRow,
  MedicalProfileRow,
  PatientActor,
  PatientComplaintPlan,
  PatientCase,
  PatientCore,
  PatientIntakeInput,
  PatientProfileUpdateInput,
  PatientLedger,
  PatientLedgerEntry,
  PatientPaymentCorrectionHistoryEntry,
  PatientTreatmentPlan,
  OdontogramMark,
  OdontogramSaveInput,
  PatientPlanTemplateRow,
  PatientPlanTemplateStageRow,
  PatientRow,
  ResolvedPatientPlan,
  WorkEntryCase,
  WorkEntryCaseRow,
  WorkEntryCaseUpdateInput,
  TreatmentProgressRow,
  PatientPaymentsReport,
  PatientPaymentMethod,
  PatientSaleProduct,
  PatientProductSaleDetails,
  PatientProductSaleLine,
  PatientProductSaleReportRow,
  PatientDirectoryCounts,
  PatientDirectoryFilter,
  PatientRegistrationContextRow,
} from "./patientCare.types";

const patientColumns = `patient_id, patient_number, full_name, date_of_birth, age_years, sex, phone, address, preferred_language,
  emergency_contact_name, emergency_contact_relation, emergency_contact_phone, status, registered_on, row_version`;

// Work Entry joins patients to chief_complaints, which has its own `status`
// column. Keep this list derived from the canonical patient projection while
// qualifying every field used by that join.
const workEntryPatientColumns = patientColumns.split(",").map((column) => `p.${column.trim()}`).join(", ");

export async function clinicPatientNumberSettings(actor: PatientActor): Promise<ClinicPatientNumberRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT p.patient_number_prefix, p.default_branch_id
       FROM clinic_profile p
       JOIN branches b ON b.branch_id = p.default_branch_id AND b.status = 'active'
      WHERE p.id = 1`,
  ).first<ClinicPatientNumberRow>();
}

export async function nextPatientNumberSequence(actor: PatientActor, timestamp: string): Promise<number | null> {
  const row = await actor.clinicDatabase.prepare(
    `UPDATE clinic_counters
        SET current_value = MAX(
          current_value,
          COALESCE((
            SELECT MAX(CAST(substr(patient.patient_number, length(profile.patient_number_prefix) + 2) AS INTEGER))
              FROM clinic_profile profile
              JOIN patients patient
                ON substr(patient.patient_number, 1, length(profile.patient_number_prefix) + 1) = profile.patient_number_prefix || '-'
             WHERE profile.id = 1
               AND substr(patient.patient_number, length(profile.patient_number_prefix) + 2) <> ''
               AND substr(patient.patient_number, length(profile.patient_number_prefix) + 2) NOT GLOB '*[^0-9]*'
          ), 0)
        ) + 1,
            updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
      WHERE counter_key = 'patient_number'
      RETURNING current_value`,
  ).bind(timestamp, actor.clinicUserId).first<{ current_value: number }>();
  return row?.current_value ?? null;
}

export async function patientRegistrationContextRow(actor: PatientActor): Promise<PatientRegistrationContextRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT p.patient_number_prefix, c.current_value,
            COALESCE(MAX(CAST(substr(patient.patient_number, length(p.patient_number_prefix) + 2) AS INTEGER)), 0) AS max_patient_sequence
       FROM clinic_profile p
       JOIN clinic_counters c ON c.counter_key = 'patient_number'
       LEFT JOIN patients patient
         ON substr(patient.patient_number, 1, length(p.patient_number_prefix) + 1) = p.patient_number_prefix || '-'
        AND substr(patient.patient_number, length(p.patient_number_prefix) + 2) <> ''
        AND substr(patient.patient_number, length(p.patient_number_prefix) + 2) NOT GLOB '*[^0-9]*'
      WHERE p.id = 1
      GROUP BY p.patient_number_prefix, c.current_value`,
  ).first<PatientRegistrationContextRow>();
}

export async function findPatientPlanTemplates(
  actor: PatientActor,
  protocolIds: string[],
): Promise<{ protocols: PatientPlanTemplateRow[]; stages: PatientPlanTemplateStageRow[] }> {
  if (protocolIds.length === 0) return { protocols: [], stages: [] };
  const placeholders = protocolIds.map(() => "?").join(", ");
  const [protocols, stages] = await Promise.all([
    actor.clinicDatabase.prepare(
      `SELECT protocol_id, name, tooth_scope, records_canal_measurements, uses_mobility_grade, active
         FROM treatment_protocols
        WHERE protocol_id IN (${placeholders})`,
    ).bind(...protocolIds).all<PatientPlanTemplateRow>(),
    actor.clinicDatabase.prepare(
      `SELECT protocol_stage_id, protocol_id, stage_order, stage_name, price, active
         FROM protocol_stages
        WHERE protocol_id IN (${placeholders})
        ORDER BY protocol_id, stage_order`,
    ).bind(...protocolIds).all<PatientPlanTemplateStageRow>(),
  ]);
  return { protocols: protocols.results, stages: stages.results };
}

export async function findActivePatientBranch(actor: PatientActor, patientId: string): Promise<string | null> {
  const row = await actor.clinicDatabase.prepare(
    "SELECT registration_branch_id FROM patients WHERE patient_id = ? AND status = 'active'",
  ).bind(patientId).first<{ registration_branch_id: string }>();
  return row?.registration_branch_id ?? null;
}

type PatientTreatmentPlanCaseRow = {
  chief_complaint_id: string;
  chief_complaint: string;
  opened_on: string;
  status: PatientTreatmentPlan["status"];
  row_version: number;
  outcome_note: string | null;
  closed_on: string | null;
};

type PatientTreatmentPlanProtocolRow = {
  chief_complaint_id: string;
  chief_complaint_treatment_protocol_id: string;
  row_version: number;
  protocol_name: string;
  tooth_code: string | null;
  treatment_area: string | null;
  status: PatientTreatmentPlan["protocols"][number]["status"];
};

type PatientTreatmentPlanStageRow = {
  chief_complaint_treatment_protocol_id: string;
  chief_complaint_treatment_protocol_stage_id: string;
  row_version: number;
  stage_name: string;
  stage_order: number;
  price: number;
  status: PatientTreatmentPlan["protocols"][number]["stages"][number]["status"];
  completed_on: string | null;
  completed_at: string | null;
  completed_doctors: string | null;
  has_linked_charge: number;
};

/**
 * Fetches only patient-specific plan facts. Reusable treatment templates are
 * deliberately excluded: they are not part of the patient's clinical history.
 */
export async function readPatientTreatmentPlanRows(
  actor: PatientActor,
  patientId: string,
): Promise<{
  cases: PatientTreatmentPlanCaseRow[];
  protocols: PatientTreatmentPlanProtocolRow[];
  stages: PatientTreatmentPlanStageRow[];
}> {
  const [cases, protocols, stages] = await Promise.all([
    actor.clinicDatabase.prepare(
      `SELECT chief_complaint_id, chief_complaint, opened_on, status, row_version, outcome_note, closed_on
         FROM chief_complaints
        WHERE patient_id = ?
        ORDER BY opened_on DESC, created_at DESC`,
    ).bind(patientId).all<PatientTreatmentPlanCaseRow>(),
    actor.clinicDatabase.prepare(
      `SELECT pp.chief_complaint_id, pp.chief_complaint_treatment_protocol_id, pp.row_version,
              pp.protocol_name, pp.tooth_code, pp.treatment_area, pp.status
         FROM chief_complaint_treatment_protocols pp
         JOIN chief_complaints c ON c.chief_complaint_id = pp.chief_complaint_id
        WHERE c.patient_id = ?
        ORDER BY pp.created_at`,
    ).bind(patientId).all<PatientTreatmentPlanProtocolRow>(),
    actor.clinicDatabase.prepare(
      `SELECT ps.chief_complaint_treatment_protocol_id,
              ps.chief_complaint_treatment_protocol_stage_id, ps.row_version, ps.stage_name,
              ps.stage_order, ps.price, ps.status, ps.completed_on, ps.completed_at,
              (SELECT GROUP_CONCAT(s.full_name, ' · ')
                 FROM chief_complaint_treatment_protocol_stage_completed_doctors d
                 JOIN staff_profiles s ON s.staff_id = d.staff_id
                WHERE d.chief_complaint_treatment_protocol_stage_id = ps.chief_complaint_treatment_protocol_stage_id
              ) AS completed_doctors,
              EXISTS (
                SELECT 1 FROM patient_ledger_entries ledger
                 WHERE ledger.patient_id = c.patient_id AND ledger.entry_type = 'charge'
                   AND ledger.source_case_id = c.chief_complaint_id
                   AND ledger.source_protocol_id = pp.chief_complaint_treatment_protocol_id
                   AND ledger.source_stage_id = ps.chief_complaint_treatment_protocol_stage_id
              ) AS has_linked_charge
         FROM chief_complaint_treatment_protocol_stages ps
         JOIN chief_complaint_treatment_protocols pp
           ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
         JOIN chief_complaints c ON c.chief_complaint_id = pp.chief_complaint_id
        WHERE c.patient_id = ?
        ORDER BY ps.stage_order`,
    ).bind(patientId).all<PatientTreatmentPlanStageRow>(),
  ]);
  return { cases: cases.results, protocols: protocols.results, stages: stages.results };
}

type PatientLedgerEntryRow = {
  patient_ledger_entry_id: string;
  entry_date: string;
  recorded_at: string;
  entry_type: "charge" | "payment";
  status: "recorded" | "corrected" | "voided";
  amount: number;
  discount_amount: number;
  payment_method: PatientLedgerEntry["paymentMethod"];
  money_account_id: string | null;
  receipt_number: string | null;
  for_label: string | null;
  note: string | null;
  reverses_entry_id: string | null;
  supersedes_entry_id: string | null;
  correction_reason: string | null;
  adjustment_amount: number;
  row_version: number;
  editable: number;
  running_balance: number;
};

type PatientLedgerSummaryRow = {
  total_billed: number;
  total_collected: number;
  total_discount: number;
  outstanding_due: number;
};

export type PatientLedgerCursor = {
  entryDate: string;
  recordedAt: string;
  patientLedgerEntryId: string;
};

function ledgerEntry(row: PatientLedgerEntryRow): PatientLedgerEntry {
  return {
    patientLedgerEntryId: row.patient_ledger_entry_id,
    entryDate: row.entry_date,
    recordedAt: row.recorded_at,
    entryType: row.reverses_entry_id ? "reversal" : row.supersedes_entry_id ? "correction" : row.entry_type,
    status: row.status,
    amount: row.adjustment_amount || row.amount,
    discountAmount: row.discount_amount,
    paymentMethod: row.payment_method,
    moneyAccountId: row.money_account_id,
    receiptNumber: row.receipt_number,
    forLabel: row.for_label,
    note: row.note,
    reversesEntryId: row.reverses_entry_id,
    supersedesEntryId: row.supersedes_entry_id,
    correctionReason: row.correction_reason,
    rowVersion: row.row_version,
    editable: row.editable === 1,
    runningBalance: row.running_balance,
    productSale: null,
  };
}

type PatientSaleLineRow = {
  patient_product_sale_id: string;
  patient_ledger_entry_id: string;
  sale_date: string;
  total_amount: number;
  patient_product_sale_line_id: string;
  product_id: string | null;
  item_name_snapshot: string;
  unit_snapshot: string;
  quantity: number;
  unit_price: number;
  line_amount: number;
};

export async function listSellablePatientProductRows(actor: PatientActor): Promise<PatientSaleProduct[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT product_id, name, unit, default_selling_price
       FROM products
      WHERE sell_to_patients = 1
      ORDER BY name COLLATE NOCASE, product_id`,
  ).all<{ product_id: string; name: string; unit: string; default_selling_price: number }>();
  return result.results.map((row) => ({
    productId: row.product_id,
    name: row.name,
    unit: row.unit,
    defaultSellingPrice: row.default_selling_price,
  }));
}

/**
 * Returns a bounded statement from the resolved clinic database. The window
 * calculation intentionally happens before any month/cursor filter, so a
 * page's running balances always include the patient's earlier history.
 */
export async function readPatientLedgerRows(
  actor: PatientActor,
  patientId: string,
  month: string | null,
  cursor: PatientLedgerCursor | null,
  limit: number,
): Promise<PatientLedger> {
  const filters: string[] = [];
  const bindings: unknown[] = [patientId];
  if (month) {
    filters.push("substr(entry_date, 1, 7) = ?");
    bindings.push(month);
  }
  if (cursor) {
    filters.push(`(
      entry_date < ?
      OR (entry_date = ? AND recorded_at < ?)
      OR (entry_date = ? AND recorded_at = ? AND patient_ledger_entry_id < ?)
    )`);
    bindings.push(
      cursor.entryDate,
      cursor.entryDate, cursor.recordedAt,
      cursor.entryDate, cursor.recordedAt, cursor.patientLedgerEntryId,
    );
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [entries, summary] = await Promise.all([
    actor.clinicDatabase.prepare(
      `WITH patient_ledger AS (
        SELECT patient_ledger_entry_id, entry_date, recorded_at, entry_type, status,
               amount, discount_amount, payment_method, money_account_id, receipt_number,
               for_label, note, reverses_entry_id, supersedes_entry_id,
               correction_reason, adjustment_amount, row_version,
               CASE WHEN status IN ('recorded','corrected')
                      AND NOT EXISTS (SELECT 1 FROM patient_ledger_entries linked WHERE linked.reverses_entry_id = patient_ledger_entries.patient_ledger_entry_id OR linked.supersedes_entry_id = patient_ledger_entries.patient_ledger_entry_id)
                      AND NOT EXISTS (SELECT 1 FROM patient_product_sales sale WHERE sale.patient_ledger_entry_id = patient_ledger_entries.patient_ledger_entry_id)
                    THEN 1 ELSE 0 END AS editable,
               SUM(CASE entry_type
                 WHEN 'charge' THEN amount
                 WHEN 'payment' THEN CASE WHEN status = 'voided' THEN 0 ELSE -(amount + discount_amount) END
                 ELSE 0
               END + adjustment_amount) OVER (
                 ORDER BY entry_date ASC, recorded_at ASC, patient_ledger_entry_id ASC
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
               ) AS running_balance
          FROM patient_ledger_entries
         WHERE patient_id = ?
      )
      SELECT * FROM patient_ledger
      ${where}
      ORDER BY entry_date DESC, recorded_at DESC, patient_ledger_entry_id DESC
      LIMIT ?`,
    ).bind(...bindings, limit).all<PatientLedgerEntryRow>(),
    actor.clinicDatabase.prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'charge' THEN amount ELSE 0 END), 0) AS total_billed,
        COALESCE(SUM(CASE
          WHEN ledger.entry_type = 'payment'
           AND ledger.status IN ('recorded','corrected')
           AND NOT EXISTS (SELECT 1 FROM patient_ledger_entries reversal WHERE reversal.reverses_entry_id = ledger.patient_ledger_entry_id)
          THEN MAX(0, ledger.amount - COALESCE((SELECT correction.adjustment_amount FROM patient_ledger_entries correction WHERE correction.supersedes_entry_id = ledger.patient_ledger_entry_id LIMIT 1), 0))
          ELSE 0
        END), 0) AS total_collected,
        COALESCE(SUM(CASE
          WHEN ledger.entry_type = 'payment'
           AND ledger.status IN ('recorded','corrected')
           AND NOT EXISTS (SELECT 1 FROM patient_ledger_entries reversal WHERE reversal.reverses_entry_id = ledger.patient_ledger_entry_id)
          THEN ledger.discount_amount ELSE 0
        END), 0) AS total_discount,
        COALESCE(SUM(CASE
          WHEN ledger.entry_type = 'charge' THEN ledger.amount
          WHEN ledger.entry_type = 'payment' AND ledger.status != 'voided' THEN -(ledger.amount + ledger.discount_amount)
          ELSE 0
        END + ledger.adjustment_amount), 0) AS outstanding_due
       FROM patient_ledger_entries ledger
      WHERE ledger.patient_id = ?`,
    ).bind(patientId).first<PatientLedgerSummaryRow>(),
  ]);
  const mappedEntries = entries.results.map(ledgerEntry);
  const chargeIds = mappedEntries
    .filter((entry) => entry.entryType === "charge" && entry.forLabel === "Product sale")
    .map((entry) => entry.patientLedgerEntryId);
  if (chargeIds.length) {
    const placeholders = chargeIds.map(() => "?").join(",");
    const saleRows = await actor.clinicDatabase.prepare(
      `SELECT sale.patient_product_sale_id, sale.patient_ledger_entry_id, sale.sale_date, sale.total_amount,
              line.patient_product_sale_line_id, line.product_id, line.item_name_snapshot,
              line.unit_snapshot, line.quantity, line.unit_price, line.line_amount
         FROM patient_product_sales sale
         JOIN patient_product_sale_lines line ON line.patient_product_sale_id = sale.patient_product_sale_id
        WHERE sale.patient_ledger_entry_id IN (${placeholders})
          AND sale.status IN ('recorded','corrected') AND line.line_status = 'active'
        ORDER BY sale.patient_product_sale_id, line.rowid`,
    ).bind(...chargeIds).all<PatientSaleLineRow>();
    const sales = new Map<string, PatientProductSaleDetails>();
    for (const row of saleRows.results) {
      let sale = sales.get(row.patient_ledger_entry_id);
      if (!sale) {
        sale = {
          patientProductSaleId: row.patient_product_sale_id,
          saleDate: row.sale_date,
          totalAmount: row.total_amount,
          lines: [],
        };
        sales.set(row.patient_ledger_entry_id, sale);
      }
      const line: PatientProductSaleLine = {
        patientProductSaleLineId: row.patient_product_sale_line_id,
        productId: row.product_id,
        itemName: row.item_name_snapshot,
        unit: row.unit_snapshot,
        quantity: row.quantity,
        unitPrice: row.unit_price,
        amount: row.line_amount,
      };
      sale.lines.push(line);
    }
    for (const entry of mappedEntries) entry.productSale = sales.get(entry.patientLedgerEntryId) ?? null;
  }
  return {
    summary: {
      totalBilled: summary?.total_billed ?? 0,
      totalCollected: summary?.total_collected ?? 0,
      totalDiscount: summary?.total_discount ?? 0,
      outstandingDue: summary?.outstanding_due ?? 0,
    },
    entries: mappedEntries,
    nextCursor: null,
  };
}

type PatientPaymentHistoryRow = {
  action: PatientPaymentCorrectionHistoryEntry["action"];
  old_amount: number;
  new_amount: number;
  old_discount_amount: number;
  new_discount_amount: number;
  old_payment_method: PatientPaymentCorrectionHistoryEntry["oldPaymentMethod"];
  new_payment_method: PatientPaymentCorrectionHistoryEntry["newPaymentMethod"];
  old_entry_date: string;
  new_entry_date: string;
  old_status: PatientPaymentCorrectionHistoryEntry["oldStatus"];
  new_status: PatientPaymentCorrectionHistoryEntry["newStatus"];
  reason: string;
  changed_at: string;
  row_version: number;
};

export async function findPatientPaymentHistoryOwner(
  actor: PatientActor,
  paymentEntryId: string,
): Promise<{ patient_id: string; entry_type: string } | null> {
  return actor.clinicDatabase.prepare(
    `SELECT patient_id, entry_type
       FROM patient_ledger_entries
      WHERE patient_ledger_entry_id = ?`,
  ).bind(paymentEntryId).first<{ patient_id: string; entry_type: string }>();
}

export async function readPatientPaymentCorrectionHistoryRows(
  actor: PatientActor,
  paymentEntryId: string,
): Promise<PatientPaymentHistoryRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT action, old_amount, new_amount, old_discount_amount, new_discount_amount,
            old_payment_method, new_payment_method, old_entry_date, new_entry_date,
            old_status, new_status, reason, changed_at, row_version
       FROM patient_payment_correction_history
      WHERE patient_ledger_entry_id = ?
      ORDER BY row_version ASC`,
  ).bind(paymentEntryId).all<PatientPaymentHistoryRow>();
  return result.results;
}

type OdontogramEntryRow = {
  odontogram_entry_id: string;
  tooth_code: string;
  surface_code: string | null;
  condition_code: string;
};

function conditionCode(mark: OdontogramMark): string { return `${mark.slot}:${mark.value}`; }

const odontogramSlots: ReadonlySet<string> = new Set(["presence", "structure", "endodontics", "prosthesis"]);
const odontogramValues: ReadonlySet<string> = new Set([
  "erupted", "unerupted", "impacted", "extracted", "shed", "missing", "implant", "mobility",
  "sound", "decayed", "filled", "sealant", "root-treated", "retreated", "crown", "veneer", "bridge",
]);

function isOdontogramSlot(value: string | null): value is OdontogramMark["slot"] {
  return value !== null && odontogramSlots.has(value);
}

function isOdontogramValue(value: string): value is OdontogramMark["value"] {
  return odontogramValues.has(value);
}

/** Read both the canonical slot:value code and the earlier split D1 storage shape. */
export function readOdontogramMark(
  row: Pick<OdontogramEntryRow, "tooth_code" | "surface_code" | "condition_code">,
): OdontogramMark | null {
  const separator = row.condition_code.indexOf(":");
  if (separator >= 0) {
    const slot = row.condition_code.slice(0, separator);
    const value = row.condition_code.slice(separator + 1);
    if (!isOdontogramSlot(slot) || !isOdontogramValue(value)) return null;
    return { toothCode: row.tooth_code, slot, value };
  }

  // Legacy rows stored the clinical slot in surface_code and the value alone
  // in condition_code. Only recognize known clinical slots; real surfaces such
  // as M/D/O/B/L do not identify an odontogram slot.
  if (!isOdontogramSlot(row.surface_code) || !isOdontogramValue(row.condition_code)) return null;
  return { toothCode: row.tooth_code, slot: row.surface_code, value: row.condition_code };
}

export function sameOdontogramMark(left: OdontogramMark | null, right: OdontogramMark): boolean {
  return left !== null
    && left.toothCode === right.toothCode
    && left.slot === right.slot
    && left.value === right.value;
}

async function activeOdontogramEntries(actor: PatientActor, patientId: string): Promise<OdontogramEntryRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT odontogram_entry_id, tooth_code, surface_code, condition_code FROM odontogram_entries
      WHERE patient_id = ? AND status = 'active' ORDER BY recorded_at DESC, odontogram_entry_id DESC`,
  ).bind(patientId).all<OdontogramEntryRow>();
  return result.results;
}

export async function listActiveOdontogramEntries(actor: PatientActor, patientId: string): Promise<OdontogramMark[]> {
  const latest = new Map<string, OdontogramMark>();
  for (const row of await activeOdontogramEntries(actor, patientId)) {
    const mark = readOdontogramMark(row);
    if (!mark) continue;
    const key = `${mark.toothCode}:${mark.slot}`;
    if (!latest.has(key)) latest.set(key, mark);
  }
  return Array.from(latest.values()).sort((left, right) => left.toothCode.localeCompare(right.toothCode) || left.slot.localeCompare(right.slot));
}

export async function saveOdontogramEntries(
  actor: PatientActor,
  patientId: string,
  input: OdontogramSaveInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
  timestamp: string,
): Promise<OdontogramMark[]> {
  const currentByKey = new Map<string, OdontogramEntryRow>();
  for (const row of await activeOdontogramEntries(actor, patientId)) {
    const mark = readOdontogramMark(row);
    if (mark && !currentByKey.has(`${mark.toothCode}:${mark.slot}`)) currentByKey.set(`${mark.toothCode}:${mark.slot}`, row);
  }
  const requestedByKey = new Map(input.marks.map((mark) => [`${mark.toothCode}:${mark.slot}`, mark]));
  const supersedeIds = new Set<string>();
  const inserts: OdontogramMark[] = [];
  for (const [key, mark] of Array.from(requestedByKey.entries())) {
    const existing = currentByKey.get(key);
    if (existing && sameOdontogramMark(readOdontogramMark(existing), mark)) continue;
    if (existing) supersedeIds.add(existing.odontogram_entry_id);
    inserts.push(mark);
  }
  for (const removed of input.removedMarks) {
    const key = `${removed.toothCode}:${removed.slot}`;
    if (requestedByKey.has(key)) continue;
    const existing = currentByKey.get(key);
    if (existing && sameOdontogramMark(readOdontogramMark(existing), removed)) supersedeIds.add(existing.odontogram_entry_id);
  }
  const finalByKey = new Map<string, OdontogramMark>();
  for (const [key, row] of Array.from(currentByKey.entries())) {
    const mark = readOdontogramMark(row);
    if (mark && !supersedeIds.has(row.odontogram_entry_id)) finalByKey.set(key, mark);
  }
  for (const [key, mark] of Array.from(requestedByKey.entries())) finalByKey.set(key, mark);
  const finalMarks = Array.from(finalByKey.values()).sort((left, right) => left.toothCode.localeCompare(right.toothCode) || left.slot.localeCompare(right.slot));
  const clearedMarkCount = input.removedMarks.filter((removed) => {
    const key = `${removed.toothCode}:${removed.slot}`;
    const existing = currentByKey.get(key);
    return !requestedByKey.has(key) && existing !== undefined && sameOdontogramMark(readOdontogramMark(existing), removed);
  }).length;
  await actor.clinicDatabase.batch([
    ...Array.from(supersedeIds).map((entryId) => actor.clinicDatabase.prepare("UPDATE odontogram_entries SET status = 'superseded' WHERE odontogram_entry_id = ? AND status = 'active'").bind(entryId)),
    ...inserts.map((mark) => actor.clinicDatabase.prepare(
      `INSERT INTO odontogram_entries (odontogram_entry_id, patient_id, tooth_code, surface_code, condition_code, recorded_on, note, status, recorded_at, recorded_by_clinic_user_id)
       VALUES (?, ?, ?, NULL, ?, ?, NULL, 'active', ?, ?)`,
    ).bind(crypto.randomUUID(), patientId, mark.toothCode, conditionCode(mark), input.recordedOn, timestamp, actor.clinicUserId)),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_odontogram_saved', 'patient', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, patientId, safety.requestId, JSON.stringify({ markCount: finalMarks.length, changedMarkCount: inserts.length, clearedMarkCount }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 200, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(finalMarks), timestamp),
  ]);
  return finalMarks;
}

function complaintPlanStatements(
  actor: PatientActor,
  complaintPlan: PatientComplaintPlan,
  timestamp: string,
): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [
    actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaints (
        chief_complaint_id, patient_id, branch_id, chief_complaint, opened_on, status,
        created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id
      ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`,
    ).bind(
      complaintPlan.chiefComplaintId, complaintPlan.patientId, complaintPlan.branchId,
      complaintPlan.chiefComplaint, complaintPlan.openedOn, timestamp, timestamp,
      actor.clinicUserId, actor.clinicUserId,
    ),
  ];

  for (const plan of complaintPlan.plans) {
    const patientPlanId = crypto.randomUUID();
    statements.push(actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_treatment_protocols (
        chief_complaint_treatment_protocol_id, chief_complaint_id, source_protocol_id,
        protocol_name, tooth_code, treatment_area, records_canal_measurements,
        uses_mobility_grade, status, created_at, updated_at,
        created_by_clinic_user_id, updated_by_clinic_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
    ).bind(
      patientPlanId, complaintPlan.chiefComplaintId, plan.sourceProtocolId,
      plan.protocolName, plan.toothCode, plan.treatmentArea,
      Number(plan.recordsCanalMeasurements), Number(plan.usesMobilityGrade),
      timestamp, timestamp, actor.clinicUserId, actor.clinicUserId,
    ));

    plan.stages.forEach((stage, index) => {
      statements.push(actor.clinicDatabase.prepare(
        `INSERT INTO chief_complaint_treatment_protocol_stages (
          chief_complaint_treatment_protocol_stage_id, chief_complaint_treatment_protocol_id,
          source_protocol_stage_id, stage_order, stage_name, price, status,
          created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(), patientPlanId, stage.sourceProtocolStageId, index + 1,
        stage.stageName, stage.price, timestamp, timestamp,
        actor.clinicUserId, actor.clinicUserId,
      ));
    });
  }
  return statements;
}

export async function insertPatientIntake(
  actor: PatientActor,
  patientId: string,
  patientNumber: string,
  branchId: string,
  input: PatientIntakeInput,
  allergyIds: string[],
  complaintPlan: PatientComplaintPlan | undefined,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string; response: PatientCore },
  timestamp: string,
  pendingIntakeId: string | null = null,
): Promise<void> {
  const profile = input.medicalProfile;
  const patientColumns = `patient_id, patient_number, registration_branch_id, full_name, date_of_birth, age_years, sex, phone, address, preferred_language,
        emergency_contact_name, emergency_contact_relation, emergency_contact_phone, status, registered_on, created_at, updated_at,
        created_by_clinic_user_id, updated_by_clinic_user_id`;
  const patientValues = `?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?`;
  const patientStatement = pendingIntakeId
    ? actor.clinicDatabase.prepare(
      `INSERT INTO patients (${patientColumns})
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM patient_intakes WHERE patient_intake_id = ? AND status = 'pending')`,
    ).bind(
      patientId, patientNumber, branchId, input.fullName, input.dateOfBirth, input.ageYears, input.sex, input.phone, input.address, input.preferredLanguage ?? null,
      input.emergencyContactName, input.emergencyContactRelation, input.emergencyContactPhone, input.registeredOn, timestamp, timestamp,
      actor.clinicUserId, actor.clinicUserId, pendingIntakeId,
    )
    : actor.clinicDatabase.prepare(`INSERT INTO patients (${patientColumns}) VALUES (${patientValues})`).bind(
      patientId, patientNumber, branchId, input.fullName, input.dateOfBirth, input.ageYears, input.sex, input.phone, input.address, input.preferredLanguage ?? null,
      input.emergencyContactName, input.emergencyContactRelation, input.emergencyContactPhone, input.registeredOn, timestamp, timestamp,
      actor.clinicUserId, actor.clinicUserId,
    );
  await actor.clinicDatabase.batch([
    patientStatement,
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_medical_profiles (
        patient_id, conditions_summary, current_medications_summary, habits_summary, medical_notes,
        verified_on, verified_by_clinic_user_id, updated_at, updated_by_clinic_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      patientId, profile.conditionsSummary, profile.currentMedicationsSummary, profile.habitsSummary, profile.medicalNotes,
      profile.verifiedOn, profile.verifiedOn ? actor.clinicUserId : null, timestamp, actor.clinicUserId,
    ),
    ...input.allergies.map((allergy, index) => actor.clinicDatabase.prepare(
      `INSERT INTO patient_allergies (
        patient_allergy_id, patient_id, allergen, reaction, severity, status, note, recorded_on,
        recorded_by_clinic_user_id, updated_at, updated_by_clinic_user_id
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
    ).bind(
      allergyIds[index], patientId, allergy.allergen, allergy.reaction, allergy.severity, allergy.note,
      allergy.recordedOn, actor.clinicUserId, timestamp, actor.clinicUserId,
    )),
    ...(complaintPlan ? complaintPlanStatements(actor, complaintPlan, timestamp) : []),
    ...(pendingIntakeId ? [actor.clinicDatabase.prepare(
      `UPDATE patient_intakes SET status = 'approved', patient_id = ?, reviewed_at = ?,
          reviewed_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE patient_intake_id = ? AND status = 'pending'
          AND EXISTS (SELECT 1 FROM patients WHERE patient_id = ?)`,
    ).bind(patientId, timestamp, actor.clinicUserId, pendingIntakeId, patientId)] : []),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_registered', 'patient', ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(), actor.clinicUserId, patientId, safety.requestId,
      JSON.stringify({ patientNumber, allergyCount: input.allergies.length, chiefComplaintId: complaintPlan?.chiefComplaintId ?? null, plannedProtocolCount: complaintPlan?.plans.length ?? 0 }), timestamp,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(
      actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
      JSON.stringify(safety.response), timestamp,
    ),
  ]);
}

export async function insertPatientComplaintPlan(
  actor: PatientActor,
  complaintPlan: PatientComplaintPlan,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
  timestamp: string,
): Promise<void> {
  await actor.clinicDatabase.batch([
    ...complaintPlanStatements(actor, complaintPlan, timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_treatment_plan_opened', 'chief_complaint', ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(), actor.clinicUserId, complaintPlan.chiefComplaintId, safety.requestId,
      JSON.stringify({ patientId: complaintPlan.patientId, plannedProtocolCount: complaintPlan.plans.length }), timestamp,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(
      actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
      JSON.stringify(complaintPlan), timestamp,
    ),
  ]);
}

export async function insertPatientCase(
  actor: PatientActor,
  patientCase: PatientCase,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
  timestamp: string,
): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaints (chief_complaint_id, patient_id, branch_id, chief_complaint, opened_on, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`,
    ).bind(patientCase.chiefComplaintId, patientCase.patientId, patientCase.branchId, patientCase.chiefComplaint, patientCase.openedOn, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_case_opened', 'chief_complaint', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, patientCase.chiefComplaintId, safety.requestId, JSON.stringify({ patientId: patientCase.patientId }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(patientCase), timestamp),
  ]);
}

export async function findPatientCore(actor: PatientActor, patientId: string): Promise<PatientCore | null> {
  const patient = await actor.clinicDatabase.prepare(`SELECT ${patientColumns} FROM patients WHERE patient_id = ?`).bind(patientId).first<PatientRow>();
  if (!patient) return null;
  const [medicalProfile, allergies, complaint] = await Promise.all([
    actor.clinicDatabase.prepare(
      `SELECT patient_id, conditions_summary, current_medications_summary, habits_summary, medical_notes, verified_on, row_version
         FROM patient_medical_profiles WHERE patient_id = ?`,
    ).bind(patientId).first<MedicalProfileRow>(),
    actor.clinicDatabase.prepare(
      `SELECT patient_allergy_id, allergen, reaction, severity, status, note, recorded_on, row_version
         FROM patient_allergies WHERE patient_id = ? ORDER BY recorded_on, patient_allergy_id`,
    ).bind(patientId).all<AllergyRow>(),
    actor.clinicDatabase.prepare(
      `SELECT chief_complaint_id FROM chief_complaints
        WHERE patient_id = ? AND status = 'open' ORDER BY opened_on DESC, created_at DESC LIMIT 1`,
    ).bind(patientId).first<{ chief_complaint_id: string }>(),
  ]);
  return {
    patientId: patient.patient_id,
    patientNumber: patient.patient_number,
    fullName: patient.full_name,
    dateOfBirth: patient.date_of_birth,
    ageYears: patient.age_years,
    sex: patient.sex,
    phone: patient.phone,
    address: patient.address,
    preferredLanguage: patient.preferred_language,
    emergencyContactName: patient.emergency_contact_name,
    emergencyContactRelation: patient.emergency_contact_relation,
    emergencyContactPhone: patient.emergency_contact_phone,
    status: patient.status,
    registeredOn: patient.registered_on,
    rowVersion: patient.row_version,
    chiefComplaintId: complaint?.chief_complaint_id,
    medicalProfile: {
      conditionsSummary: medicalProfile?.conditions_summary ?? null,
      currentMedicationsSummary: medicalProfile?.current_medications_summary ?? null,
      habitsSummary: medicalProfile?.habits_summary ?? null,
      medicalNotes: medicalProfile?.medical_notes ?? null,
      verifiedOn: medicalProfile?.verified_on ?? null,
      rowVersion: medicalProfile?.row_version ?? 1,
    },
    allergies: allergies.results.map((allergy) => ({
      patientAllergyId: allergy.patient_allergy_id,
      allergen: allergy.allergen,
      reaction: allergy.reaction,
      severity: allergy.severity ?? "unknown",
      status: allergy.status,
      note: allergy.note,
      recordedOn: allergy.recorded_on,
      rowVersion: allergy.row_version,
    })),
  };
}

function patientDirectoryCohortSql(filter: PatientDirectoryFilter, parameters: unknown[]): string {
  if (!filter.monthStart || !filter.monthEnd) return "";
  if (filter.cohort === "all" || filter.cohort === "new") {
    parameters.push(filter.monthStart, filter.monthEnd);
    return " AND p.registered_on BETWEEN ? AND ?";
  }
  parameters.push(filter.monthStart, filter.monthEnd, filter.monthStart, filter.monthEnd);
  return ` AND NOT (p.registered_on BETWEEN ? AND ?)
    AND EXISTS (SELECT 1 FROM chief_complaints c WHERE c.patient_id = p.patient_id AND c.opened_on BETWEEN ? AND ?)`;
}

export async function searchPatientRows(actor: PatientActor, filter: PatientDirectoryFilter, afterPatientNumber: string | null, limit: number): Promise<PatientRow[]> {
  const like = `%${filter.query.replace(/[\\%_]/g, "\\$&")}%`;
  const parameters: unknown[] = [filter.query, like, like, like];
  const cohortSql = patientDirectoryCohortSql(filter, parameters);
  parameters.push(afterPatientNumber, afterPatientNumber, limit);
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${patientColumns}
       FROM patients p
      WHERE p.status = 'active'
        AND (? = '' OR full_name LIKE ? ESCAPE '\\' COLLATE NOCASE OR phone LIKE ? ESCAPE '\\' OR patient_number LIKE ? ESCAPE '\\' COLLATE NOCASE)
        ${cohortSql}
        AND (? IS NULL OR patient_number < ?)
      ORDER BY patient_number DESC
      LIMIT ?`,
  ).bind(...parameters).all<PatientRow>();
  return result.results;
}

export async function countPatientDirectoryRows(actor: PatientActor, filter: PatientDirectoryFilter): Promise<PatientDirectoryCounts> {
  const like = `%${filter.query.replace(/[\\%_]/g, "\\$&")}%`;
  if (!filter.monthStart || !filter.monthEnd) {
    const row = await actor.clinicDatabase.prepare(
      `SELECT COUNT(*) AS all_count FROM patients p
        WHERE p.status = 'active'
          AND (? = '' OR full_name LIKE ? ESCAPE '\\' COLLATE NOCASE OR phone LIKE ? ESCAPE '\\' OR patient_number LIKE ? ESCAPE '\\' COLLATE NOCASE)`,
    ).bind(filter.query, like, like, like).first<{ all_count: number }>();
    return { all: Number(row?.all_count ?? 0), new: 0, regular: 0 };
  }
  const row = await actor.clinicDatabase.prepare(
    `SELECT
       SUM(CASE WHEN p.registered_on BETWEEN ? AND ? THEN 1 ELSE 0 END) AS all_count,
       SUM(CASE WHEN p.registered_on BETWEEN ? AND ? THEN 1 ELSE 0 END) AS new_count,
       SUM(CASE WHEN NOT (p.registered_on BETWEEN ? AND ?)
         AND EXISTS (SELECT 1 FROM chief_complaints c WHERE c.patient_id = p.patient_id AND c.opened_on BETWEEN ? AND ?)
         THEN 1 ELSE 0 END) AS regular_count
     FROM patients p
     WHERE p.status = 'active'
       AND (? = '' OR full_name LIKE ? ESCAPE '\\' COLLATE NOCASE OR phone LIKE ? ESCAPE '\\' OR patient_number LIKE ? ESCAPE '\\' COLLATE NOCASE)`,
  ).bind(
    filter.monthStart, filter.monthEnd,
    filter.monthStart, filter.monthEnd,
    filter.monthStart, filter.monthEnd, filter.monthStart, filter.monthEnd,
    filter.query, like, like, like,
  ).first<{ all_count: number; new_count: number | null; regular_count: number | null }>();
  return { all: Number(row?.all_count ?? 0), new: Number(row?.new_count ?? 0), regular: Number(row?.regular_count ?? 0) };
}

/** Lists each case as its own worklist row, together with its patient.
 * Patients with no case deliberately do not belong in the clinical worklist.
 * The query stays inside the resolved clinic database; the browser never
 * chooses a branch or tenant. */
export async function listWorkEntryCaseRows(actor: PatientActor): Promise<WorkEntryCaseRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${workEntryPatientColumns},
        c.chief_complaint_id, c.chief_complaint, c.opened_on, c.status AS case_status, c.row_version AS case_row_version,
        (
          SELECT COUNT(*)
            FROM chief_complaint_treatment_protocols pp
           WHERE pp.chief_complaint_id = c.chief_complaint_id
             AND pp.status != 'cancelled'
        ) AS treatment_protocol_count
       FROM chief_complaints c
       JOIN patients p ON p.patient_id = c.patient_id
      WHERE p.status = 'active'
      ORDER BY c.opened_on DESC, c.created_at DESC, c.chief_complaint_id DESC`,
  ).all<PatientRow & {
    chief_complaint_id: string;
    chief_complaint: string;
    opened_on: string;
    case_status: "open" | "completed" | "closed";
    case_row_version: number;
    treatment_protocol_count: number;
  }>();
  return result.results.map((row) => {
    const treatmentProtocolCount = row.treatment_protocol_count;
    const worklistStatus: WorkEntryCaseRow["cases"][number]["worklistStatus"] = row.case_status === "completed" || row.case_status === "closed"
      ? "complete"
      : treatmentProtocolCount > 0 ? "in_progress" : "open";
    const patientCase = {
      chiefComplaintId: row.chief_complaint_id,
      chiefComplaint: row.chief_complaint,
      openedOn: row.opened_on,
      status: row.case_status,
      rowVersion: row.case_row_version,
      treatmentProtocolCount,
      worklistStatus,
    };
    return {
      patientId: row.patient_id,
      patientNumber: row.patient_number,
      fullName: row.full_name,
      dateOfBirth: row.date_of_birth,
      ageYears: row.age_years,
      sex: row.sex,
      phone: row.phone,
      status: row.status,
      registeredOn: row.registered_on,
      rowVersion: row.row_version,
      cases: [patientCase],
      latestCase: patientCase,
    };
  });
}

type TreatmentProgressDatabaseRow = {
  patient_id: string;
  patient_number: string;
  full_name: string;
  plan_title: string | null;
  completed_stages: number;
  total_stages: number;
  doctor_names: string | null;
  next_return_on: string | null;
};

/** Builds the incomplete-treatment worklist from canonical Clinic D1 facts. */
export async function listTreatmentProgressRows(actor: PatientActor): Promise<TreatmentProgressRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT p.patient_id, p.patient_number, p.full_name,
            GROUP_CONCAT(DISTINCT pp.protocol_name) AS plan_title,
            COUNT(DISTINCT CASE WHEN ps.status = 'done' THEN ps.chief_complaint_treatment_protocol_stage_id END) AS completed_stages,
            COUNT(DISTINCT CASE WHEN ps.status != 'cancelled' THEN ps.chief_complaint_treatment_protocol_stage_id END) AS total_stages,
            MIN(CASE WHEN f.status = 'pending' THEN f.due_on END) AS next_return_on,
            (
              SELECT GROUP_CONCAT(DISTINCT staff.full_name)
                FROM staff_profiles staff
               WHERE staff.staff_id IN (
                 SELECT cd.staff_id
                   FROM chief_complaint_case_doctors cd
                   JOIN chief_complaints cc ON cc.chief_complaint_id = cd.chief_complaint_id
                  WHERE cc.patient_id = p.patient_id
                 UNION
                 SELECT completed.staff_id
                   FROM chief_complaint_treatment_protocol_stage_completed_doctors completed
                   JOIN chief_complaint_treatment_protocol_stages completed_stage
                     ON completed_stage.chief_complaint_treatment_protocol_stage_id = completed.chief_complaint_treatment_protocol_stage_id
                   JOIN chief_complaint_treatment_protocols completed_protocol
                     ON completed_protocol.chief_complaint_treatment_protocol_id = completed_stage.chief_complaint_treatment_protocol_id
                   JOIN chief_complaints completed_case
                     ON completed_case.chief_complaint_id = completed_protocol.chief_complaint_id
                  WHERE completed_case.patient_id = p.patient_id
               )
            ) AS doctor_names
       FROM patients p
       JOIN chief_complaints c ON c.patient_id = p.patient_id AND c.status = 'open'
       JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_id = c.chief_complaint_id AND pp.status != 'cancelled'
       JOIN chief_complaint_treatment_protocol_stages ps ON ps.chief_complaint_treatment_protocol_id = pp.chief_complaint_treatment_protocol_id
       LEFT JOIN follow_ups f ON f.patient_id = p.patient_id
      WHERE p.status = 'active'
      GROUP BY p.patient_id, p.patient_number, p.full_name
     HAVING total_stages > 0 AND completed_stages < total_stages
      ORDER BY CASE WHEN next_return_on IS NULL THEN 1 ELSE 0 END, next_return_on, p.full_name COLLATE NOCASE, p.patient_number`,
  ).all<TreatmentProgressDatabaseRow>();
  return result.results.map((row) => ({
    patientId: row.patient_id,
    patientNumber: row.patient_number,
    fullName: row.full_name,
    planTitle: row.plan_title ?? "Treatment plan",
    completedStages: row.completed_stages,
    totalStages: row.total_stages,
    doctorNames: row.doctor_names?.split(",").map((name) => name.trim()).filter(Boolean) ?? [],
    nextReturnOn: row.next_return_on,
  }));
}

export async function readPatientPaymentsReport(
  actor: PatientActor,
  from: string,
  to: string,
): Promise<PatientPaymentsReport> {
  const [received, outstanding] = await Promise.all([
    actor.clinicDatabase.prepare(
      `SELECT payment.patient_ledger_entry_id, payment.patient_id, patient.patient_number,
              patient.full_name AS patient_name, payment.entry_date AS payment_date,
              payment.recorded_at, payment.amount AS payment_amount, payment.discount_amount,
              payment.payment_method, payment.receipt_number, payment.money_account_id,
              payment.note, payment.row_version,
              payment.status,
              CASE WHEN payment.status IN ('recorded','corrected') AND NOT EXISTS (SELECT 1 FROM patient_ledger_entries linked
                                     WHERE linked.reverses_entry_id = payment.patient_ledger_entry_id
                                        OR linked.supersedes_entry_id = payment.patient_ledger_entry_id)
                   THEN 1 ELSE 0 END AS editable
         FROM patient_ledger_entries payment
         JOIN patients patient ON patient.patient_id = payment.patient_id
        WHERE payment.entry_type = 'payment' AND payment.status IN ('recorded','corrected','voided')
          AND payment.entry_date >= ? AND payment.entry_date <= ?
          AND (payment.amount > 0 OR payment.discount_amount > 0 OR payment.status = 'voided')
        ORDER BY payment.entry_date DESC, payment.recorded_at DESC, payment.patient_ledger_entry_id DESC
        LIMIT 1000`,
    ).bind(from, to).all<{
      patient_ledger_entry_id: string;
      patient_id: string; patient_number: string; patient_name: string;
      payment_date: string; recorded_at: string; payment_amount: number; discount_amount: number;
      payment_method: PatientPaymentMethod; receipt_number: string | null; money_account_id: string | null;
      note: string | null; status: "recorded" | "corrected" | "voided"; row_version: number; editable: number;
    }>(),
    actor.clinicDatabase.prepare(
      `SELECT patient.patient_id, patient.patient_number, patient.full_name AS patient_name,
              balance.current_due_amount,
              COALESCE((
                SELECT GROUP_CONCAT(DISTINCT protocol.protocol_name)
                  FROM chief_complaints complaint
                  JOIN chief_complaint_treatment_protocols protocol
                    ON protocol.chief_complaint_id = complaint.chief_complaint_id
                 WHERE complaint.patient_id = patient.patient_id
                   AND complaint.status = 'open'
                   AND protocol.status != 'cancelled'
              ), 'General treatment') AS plan_title
         FROM patient_account_balances balance
         JOIN patients patient ON patient.patient_id = balance.patient_id AND patient.status = 'active'
        WHERE balance.current_due_amount > 0
        ORDER BY balance.current_due_amount DESC, patient.full_name COLLATE NOCASE, patient.patient_number
        LIMIT 1000`,
    ).all<{
      patient_id: string; patient_number: string; patient_name: string; plan_title: string; current_due_amount: number;
    }>(),
  ]);
  return {
    received: received.results.map((row) => ({
      patientLedgerEntryId: row.patient_ledger_entry_id,
      patientId: row.patient_id,
      patientNumber: row.patient_number,
      patientName: row.patient_name,
      paymentDate: row.payment_date,
      recordedAt: row.recorded_at,
      amount: row.payment_amount,
      discountAmount: row.discount_amount,
      status: row.status,
      rowVersion: row.row_version,
      editable: row.editable === 1,
      paymentMethod: row.payment_method,
      receiptNumber: row.receipt_number,
      moneyAccountId: row.money_account_id,
      note: row.note,
    })),
    outstanding: outstanding.results.map((row) => ({
      patientId: row.patient_id,
      patientNumber: row.patient_number,
      patientName: row.patient_name,
      planTitle: row.plan_title,
      currentDueAmount: row.current_due_amount,
    })),
  };
}

export async function readPatientProductSalesReport(
  actor: PatientActor,
  from: string,
  to: string,
  patientId?: string,
): Promise<PatientProductSaleReportRow[]> {
  const patientFilter = patientId ? " AND patient_id = ?" : "";
  const bindings = patientId ? [from, to, patientId] : [from, to];
  const rows = await actor.clinicDatabase.prepare(
    `WITH limited_sales AS (
       SELECT patient_product_sale_id
         FROM patient_product_sales
         WHERE sale_date >= ? AND sale_date <= ? AND status IN ('recorded','corrected')
           ${patientFilter}
        ORDER BY sale_date DESC, recorded_at DESC, patient_product_sale_id DESC
        LIMIT 1000
     )
     SELECT sale.patient_product_sale_id, sale.patient_id, patient.patient_number,
            sale.patient_ledger_entry_id, sale.row_version,
            ledger.row_version AS ledger_row_version, ledger.note,
            patient.full_name AS patient_name, sale.sale_date, sale.recorded_at,
            sale.total_amount, line.patient_product_sale_line_id, line.product_id,
            line.item_name_snapshot, line.unit_snapshot, line.quantity,
            line.unit_price, line.line_amount
       FROM patient_product_sales sale
       JOIN limited_sales limited ON limited.patient_product_sale_id = sale.patient_product_sale_id
       JOIN patients patient ON patient.patient_id = sale.patient_id
       JOIN patient_ledger_entries ledger ON ledger.patient_ledger_entry_id = sale.patient_ledger_entry_id
       JOIN patient_product_sale_lines line ON line.patient_product_sale_id = sale.patient_product_sale_id
        AND line.line_status = 'active'
      ORDER BY sale.sale_date DESC, sale.recorded_at DESC, sale.patient_product_sale_id DESC, line.rowid`,
  ).bind(...bindings).all<{
    patient_product_sale_id: string;
    patient_id: string;
    patient_number: string;
    patient_ledger_entry_id: string;
    row_version: number;
    ledger_row_version: number;
    note: string | null;
    patient_name: string;
    sale_date: string;
    recorded_at: string;
    total_amount: number;
    patient_product_sale_line_id: string;
    product_id: string | null;
    item_name_snapshot: string;
    unit_snapshot: string;
    quantity: number;
    unit_price: number;
    line_amount: number;
  }>();
  const sales = new Map<string, PatientProductSaleReportRow>();
  for (const row of rows.results) {
    let sale = sales.get(row.patient_product_sale_id);
    if (!sale) {
      sale = {
        patientProductSaleId: row.patient_product_sale_id,
        patientId: row.patient_id,
        patientNumber: row.patient_number,
        patientName: row.patient_name,
        patientLedgerEntryId: row.patient_ledger_entry_id,
        rowVersion: row.row_version,
        ledgerRowVersion: row.ledger_row_version,
        note: row.note,
        saleDate: row.sale_date,
        recordedAt: row.recorded_at,
        totalAmount: row.total_amount,
        lines: [],
      };
      sales.set(sale.patientProductSaleId, sale);
    }
    sale.lines.push({
      patientProductSaleLineId: row.patient_product_sale_line_id,
      productId: row.product_id,
      itemName: row.item_name_snapshot,
      unit: row.unit_snapshot,
      quantity: row.quantity,
      unitPrice: row.unit_price,
      amount: row.line_amount,
    });
  }
  return Array.from(sales.values());
}

export async function findWorkEntryCase(actor: PatientActor, chiefComplaintId: string): Promise<WorkEntryCase | null> {
  const complaint = await actor.clinicDatabase.prepare(
    `SELECT c.chief_complaint_id, c.patient_id, c.chief_complaint, c.opened_on, c.status, c.outcome_note, c.closed_on, c.row_version,
            p.patient_number, p.full_name
       FROM chief_complaints c JOIN patients p ON p.patient_id = c.patient_id
      WHERE c.chief_complaint_id = ?`,
  ).bind(chiefComplaintId).first<{
    chief_complaint_id: string; patient_id: string; chief_complaint: string; opened_on: string;
    status: "open" | "completed" | "closed"; outcome_note: string | null; closed_on: string | null; row_version: number; patient_number: string; full_name: string;
  }>();
  if (!complaint) return null;
  const [protocols, stages, doctors] = await Promise.all([
    actor.clinicDatabase.prepare(
      `SELECT chief_complaint_treatment_protocol_id, source_protocol_id, protocol_name, tooth_code, treatment_area, status, row_version
         FROM chief_complaint_treatment_protocols WHERE chief_complaint_id = ? ORDER BY created_at, chief_complaint_treatment_protocol_id`,
    ).bind(chiefComplaintId).all<{ chief_complaint_treatment_protocol_id: string; source_protocol_id: string; protocol_name: string; tooth_code: string | null; treatment_area: string | null; status: "active" | "completed" | "cancelled"; row_version: number }>(),
    actor.clinicDatabase.prepare(
      `SELECT ps.chief_complaint_treatment_protocol_id, ps.chief_complaint_treatment_protocol_stage_id, ps.row_version, ps.source_protocol_stage_id, ps.stage_name, ps.stage_order, ps.price, ps.status
         FROM chief_complaint_treatment_protocol_stages ps
         JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
        WHERE pp.chief_complaint_id = ? ORDER BY ps.stage_order`,
    ).bind(chiefComplaintId).all<{ chief_complaint_treatment_protocol_id: string; chief_complaint_treatment_protocol_stage_id: string; row_version: number; source_protocol_stage_id: string | null; stage_name: string; stage_order: number; price: number; status: "pending" | "done" | "cancelled" }>(),
    actor.clinicDatabase.prepare(
      "SELECT staff_id FROM chief_complaint_case_doctors WHERE chief_complaint_id = ? ORDER BY staff_id",
    ).bind(chiefComplaintId).all<{ staff_id: string }>(),
  ]);
  return {
    chiefComplaintId: complaint.chief_complaint_id, patientId: complaint.patient_id,
    patientNumber: complaint.patient_number, patientName: complaint.full_name,
    chiefComplaint: complaint.chief_complaint, openedOn: complaint.opened_on, status: complaint.status, outcomeNote: complaint.outcome_note, closedOn: complaint.closed_on,
    rowVersion: complaint.row_version, caseDoctorStaffIds: doctors.results.map((doctor) => doctor.staff_id),
    protocols: protocols.results.map((protocol) => ({
      patientProtocolId: protocol.chief_complaint_treatment_protocol_id, rowVersion: protocol.row_version, sourceProtocolId: protocol.source_protocol_id,
      protocolName: protocol.protocol_name, toothCode: protocol.tooth_code, treatmentArea: protocol.treatment_area, status: protocol.status,
      stages: stages.results.filter((stage) => stage.chief_complaint_treatment_protocol_id === protocol.chief_complaint_treatment_protocol_id).map((stage) => ({
        stageId: stage.chief_complaint_treatment_protocol_stage_id, rowVersion: stage.row_version, sourceProtocolStageId: stage.source_protocol_stage_id, stageName: stage.stage_name, stageOrder: stage.stage_order, price: stage.price, status: stage.status,
      })),
    })),
  };
}

/** Updates the editable pre-planning data for an existing Work Entry case in one audited command. */
export async function updateWorkEntryCaseRecord(
  actor: PatientActor,
  chiefComplaintId: string,
  input: WorkEntryCaseUpdateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
  timestamp: string,
): Promise<void> {
  const current = await actor.clinicDatabase.prepare(
    `SELECT c.patient_id, c.branch_id, c.status, c.row_version AS case_row_version,
            p.row_version AS patient_row_version, mp.row_version AS profile_row_version
       FROM chief_complaints c
       JOIN patients p ON p.patient_id = c.patient_id
       JOIN patient_medical_profiles mp ON mp.patient_id = c.patient_id
      WHERE c.chief_complaint_id = ? AND p.status = 'active'`,
  ).bind(chiefComplaintId).first<{
    patient_id: string; branch_id: string; status: "open" | "completed" | "closed";
    case_row_version: number; patient_row_version: number; profile_row_version: number;
  }>();
  if (!current || current.patient_id !== input.patientId) throw new Error("patient_not_found");
  if (current.status !== "open") throw new Error("patient_conflict");
  if (current.patient_row_version !== input.expectedPatientRowVersion || current.profile_row_version !== input.expectedMedicalProfileRowVersion || current.case_row_version !== input.expectedCaseRowVersion) {
    throw new Error("patient_conflict");
  }

  if (input.caseDoctorStaffIds.length) {
    const placeholders = input.caseDoctorStaffIds.map(() => "?").join(", ");
    const staff = await actor.clinicDatabase.prepare(
      `SELECT COUNT(*) AS count FROM staff_profiles WHERE staff_id IN (${placeholders}) AND staff_type = 'doctor' AND status = 'active'`,
    ).bind(...input.caseDoctorStaffIds).first<{ count: number }>();
    if ((staff?.count ?? 0) !== input.caseDoctorStaffIds.length) throw new Error("invalid_doctors");
  }

  const profile = input.medicalProfile;
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE patients SET full_name = ?, age_years = ?, sex = ?, phone = ?, address = ?, emergency_contact_name = ?, emergency_contact_relation = ?, emergency_contact_phone = ?,
         updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE patient_id = ? AND row_version = ?`,
    ).bind(input.patient.fullName, input.patient.ageYears, input.patient.sex, input.patient.phone, input.patient.address, input.patient.emergencyContactName, input.patient.emergencyContactRelation, input.patient.emergencyContactPhone, timestamp, actor.clinicUserId, input.patientId, input.expectedPatientRowVersion),
    actor.clinicDatabase.prepare(
      `UPDATE patient_medical_profiles SET conditions_summary = ?, current_medications_summary = ?, habits_summary = ?, medical_notes = ?, verified_on = ?, verified_by_clinic_user_id = ?,
         updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE patient_id = ? AND row_version = ?`,
    ).bind(profile.conditionsSummary, profile.currentMedicationsSummary, profile.habitsSummary, profile.medicalNotes, profile.verifiedOn, profile.verifiedOn ? actor.clinicUserId : null, timestamp, actor.clinicUserId, input.patientId, input.expectedMedicalProfileRowVersion),
    actor.clinicDatabase.prepare(
      `UPDATE patient_allergies SET status = 'resolved', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
       WHERE patient_id = ? AND status = 'active'`,
    ).bind(timestamp, actor.clinicUserId, input.patientId),
    ...input.allergies.map((allergy) => actor.clinicDatabase.prepare(
      `INSERT INTO patient_allergies (patient_allergy_id, patient_id, allergen, reaction, severity, status, note, recorded_on, recorded_by_clinic_user_id, updated_at, updated_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), input.patientId, allergy.allergen, allergy.reaction, allergy.severity, allergy.note, allergy.recordedOn, actor.clinicUserId, timestamp, actor.clinicUserId)),
    actor.clinicDatabase.prepare(
      `UPDATE chief_complaints SET chief_complaint = ?, opened_on = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
       WHERE chief_complaint_id = ? AND row_version = ?`,
    ).bind(input.chiefComplaint, input.openedOn, timestamp, actor.clinicUserId, chiefComplaintId, input.expectedCaseRowVersion),
    actor.clinicDatabase.prepare("DELETE FROM chief_complaint_case_doctors WHERE chief_complaint_id = ?").bind(chiefComplaintId),
    ...input.caseDoctorStaffIds.map((staffId) => actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_case_doctors (chief_complaint_id, staff_id, created_at, created_by_clinic_user_id) VALUES (?, ?, ?, ?)`,
    ).bind(chiefComplaintId, staffId, timestamp, actor.clinicUserId)),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_case_intake_updated', 'chief_complaint', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, chiefComplaintId, safety.requestId, JSON.stringify({ patientId: input.patientId, caseDoctorCount: input.caseDoctorStaffIds.length, allergyCount: input.allergies.length }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 200, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ chiefComplaintId, patientId: input.patientId }), timestamp),
  ]);
}

/** Updates Patient Record profile data without changing the linked clinical case. */
export async function updatePatientProfileRecord(
  actor: PatientActor,
  patientId: string,
  input: PatientProfileUpdateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
  timestamp: string,
): Promise<void> {
  const current = await actor.clinicDatabase.prepare(
    `SELECT p.row_version AS patient_row_version, mp.row_version AS profile_row_version
       FROM patients p JOIN patient_medical_profiles mp ON mp.patient_id = p.patient_id
      WHERE p.patient_id = ? AND p.status = 'active'`,
  ).bind(patientId).first<{ patient_row_version: number; profile_row_version: number }>();
  if (!current) throw new Error("patient_not_found");
  if (current.patient_row_version !== input.expectedPatientRowVersion || current.profile_row_version !== input.expectedMedicalProfileRowVersion) throw new Error("patient_conflict");

  const profile = input.medicalProfile;
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE patients SET full_name = ?, preferred_language = ?, age_years = ?, sex = ?, phone = ?, address = ?, emergency_contact_name = ?, emergency_contact_relation = ?, emergency_contact_phone = ?,
         updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE patient_id = ? AND row_version = ?`,
    ).bind(input.patient.fullName, input.patient.preferredLanguage ?? null, input.patient.ageYears, input.patient.sex, input.patient.phone, input.patient.address, input.patient.emergencyContactName, input.patient.emergencyContactRelation, input.patient.emergencyContactPhone, timestamp, actor.clinicUserId, patientId, input.expectedPatientRowVersion),
    actor.clinicDatabase.prepare(
      `UPDATE patient_medical_profiles SET conditions_summary = ?, current_medications_summary = ?, habits_summary = ?, medical_notes = ?, verified_on = ?, verified_by_clinic_user_id = ?,
         updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE patient_id = ? AND row_version = ?`,
    ).bind(profile.conditionsSummary, profile.currentMedicationsSummary, profile.habitsSummary, profile.medicalNotes, profile.verifiedOn, profile.verifiedOn ? actor.clinicUserId : null, timestamp, actor.clinicUserId, patientId, input.expectedMedicalProfileRowVersion),
    actor.clinicDatabase.prepare(
      `UPDATE patient_allergies SET status = 'resolved', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
       WHERE patient_id = ? AND status = 'active'`,
    ).bind(timestamp, actor.clinicUserId, patientId),
    ...input.allergies.map((allergy) => actor.clinicDatabase.prepare(
      `INSERT INTO patient_allergies (patient_allergy_id, patient_id, allergen, reaction, severity, status, note, recorded_on, recorded_by_clinic_user_id, updated_at, updated_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), patientId, allergy.allergen, allergy.reaction, allergy.severity, allergy.note, allergy.recordedOn, actor.clinicUserId, timestamp, actor.clinicUserId)),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_profile_updated', 'patient', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, patientId, safety.requestId, JSON.stringify({ allergyCount: input.allergies.length }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 200, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ patientId }), timestamp),
  ]);
}

export function patientPlanStatements(actor: PatientActor, chiefComplaintId: string, plans: ResolvedPatientPlan[], timestamp: string): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [];
  for (const plan of plans) {
    const patientPlanId = crypto.randomUUID();
    statements.push(actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_treatment_protocols (chief_complaint_treatment_protocol_id, chief_complaint_id, source_protocol_id, protocol_name, tooth_code, treatment_area, records_canal_measurements, uses_mobility_grade, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
    ).bind(patientPlanId, chiefComplaintId, plan.sourceProtocolId, plan.protocolName, plan.toothCode, plan.treatmentArea, Number(plan.recordsCanalMeasurements), Number(plan.usesMobilityGrade), timestamp, timestamp, actor.clinicUserId, actor.clinicUserId));
    plan.stages.forEach((stage, index) => statements.push(actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_treatment_protocol_stages (chief_complaint_treatment_protocol_stage_id, chief_complaint_treatment_protocol_id, source_protocol_stage_id, stage_order, stage_name, price, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), patientPlanId, stage.sourceProtocolStageId, index + 1, stage.stageName, stage.price, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId)));
  }
  return statements;
}
