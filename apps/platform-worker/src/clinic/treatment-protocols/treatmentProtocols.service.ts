import { findProtocolRows, listProtocolRows } from "./treatmentProtocols.repository";
import type {
  ProtocolInput,
  ProtocolStage,
  ProtocolStageRow,
  TreatmentProtocol,
  TreatmentProtocolActor,
  TreatmentProtocolRow,
  TreatmentScope,
  UpdateProtocolInput,
} from "./treatmentProtocols.types";
import { treatmentScopes } from "./treatmentProtocols.types";

export class TreatmentProtocolError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 422,
    readonly code: "invalid_protocol" | "protocol_not_found" | "protocol_conflict",
    message: string,
  ) { super(message); }
}

const now = () => new Date().toISOString();
const maximumStageCount = 30;
const maximumMoney = 100_000_000;

function nextRowVersion(current: number): number {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const candidate = (bytes[0] % 1_000_000_000) + 1;
  return candidate === current ? candidate === 1_000_000_000 ? 1 : candidate + 1 : candidate;
}

function text(value: unknown, maximum: number): string | null {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maximum
    ? value.trim()
    : null;
}

function optionalText(value: unknown, maximum: number): string | null {
  if (value === null || value === undefined || value === "") return null;
  return text(value, maximum);
}

function flag(value: unknown): boolean | null { return typeof value === "boolean" ? value : null; }
function positiveInteger(value: unknown, maximum: number): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= maximum ? value : null;
}
function money(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maximumMoney ? value : null;
}
function scope(value: unknown): TreatmentScope | null {
  return typeof value === "string" && (treatmentScopes as readonly string[]).includes(value)
    ? value as TreatmentScope
    : null;
}

function parseStages(value: unknown): ProtocolInput["stages"] | null {
  if (!Array.isArray(value) || value.length > maximumStageCount) return null;
  const stageOrders = new Set<number>();
  const ids = new Set<string>();
  const stages: ProtocolInput["stages"] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const record = item as Record<string, unknown>;
    const protocolStageId = record.protocolStageId;
    if (protocolStageId !== undefined && (typeof protocolStageId !== "string" || !/^[0-9a-f-]{36}$/i.test(protocolStageId) || ids.has(protocolStageId))) return null;
    if (typeof protocolStageId === "string") ids.add(protocolStageId);
    const stageOrder = positiveInteger(record.stageOrder, maximumStageCount);
    const stageName = text(record.stageName, 140);
    const price = money(record.price);
    const active = flag(record.active);
    if (!stageOrder || stageOrders.has(stageOrder) || !stageName || price === null || active === null) return null;
    stageOrders.add(stageOrder);
    stages.push({ ...(typeof protocolStageId === "string" ? { protocolStageId } : {}), stageOrder, stageName, price, active });
  }
  return stages;
}

export function parseProtocolInput(value: unknown): ProtocolInput;
export function parseProtocolInput(value: unknown, update: true): UpdateProtocolInput;
export function parseProtocolInput(value: unknown, update = false): ProtocolInput | UpdateProtocolInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TreatmentProtocolError(422, "invalid_protocol", "Provide a complete treatment protocol.");
  }
  const input = value as Record<string, unknown>;
  const name = text(input.name, 140);
  const category = text(input.category, 80);
  const description = optionalText(input.description, 1_000);
  const toothScope = scope(input.toothScope);
  const recordsCanalMeasurements = flag(input.recordsCanalMeasurements);
  const usesMobilityGrade = flag(input.usesMobilityGrade);
  const active = flag(input.active);
  const stages = parseStages(input.stages);
  if (!name || !category || (input.description !== null && input.description !== undefined && description === null) || !toothScope || recordsCanalMeasurements === null || usesMobilityGrade === null || active === null || !stages || (active && !stages.some((stage) => stage.active))) {
    throw new TreatmentProtocolError(422, "invalid_protocol", "Provide a name, category, valid treatment settings, and at least one active stage for an active protocol.");
  }
  const parsed: ProtocolInput = { name, category, description, toothScope, recordsCanalMeasurements, usesMobilityGrade, active, stages };
  if (!update) return parsed;
  const rowVersion = positiveInteger(input.rowVersion, 1_000_000_000);
  if (!rowVersion) throw new TreatmentProtocolError(422, "invalid_protocol", "Refresh the protocol before saving changes.");
  return { ...parsed, rowVersion };
}

function stageView(row: ProtocolStageRow): ProtocolStage {
  return { protocolStageId: row.protocol_stage_id, stageOrder: row.stage_order, stageName: row.stage_name, price: row.price, active: row.active === 1, rowVersion: row.row_version };
}

export function protocolView(row: TreatmentProtocolRow, stages: ProtocolStageRow[]): TreatmentProtocol {
  const stageViews = stages.map(stageView);
  return {
    protocolId: row.protocol_id,
    name: row.name,
    category: row.category,
    description: row.description,
    toothScope: row.tooth_scope,
    recordsCanalMeasurements: row.records_canal_measurements === 1,
    usesMobilityGrade: row.uses_mobility_grade === 1,
    active: row.active === 1,
    starterTemplateCode: row.starter_template_code,
    starterPackVersion: row.starter_pack_version,
    rowVersion: row.row_version,
    totalPrice: stageViews.filter((stage) => stage.active).reduce((sum, stage) => sum + stage.price, 0),
    stages: stageViews,
  };
}

export async function listTreatmentProtocols(actor: TreatmentProtocolActor): Promise<TreatmentProtocol[]> {
  const { protocols, stages } = await listProtocolRows(actor);
  const stagesByProtocol = new Map<string, ProtocolStageRow[]>();
  for (const stage of stages) {
    const list = stagesByProtocol.get(stage.protocol_id) ?? [];
    list.push(stage);
    stagesByProtocol.set(stage.protocol_id, list);
  }
  return protocols.map((protocol) => protocolView(protocol, stagesByProtocol.get(protocol.protocol_id) ?? []));
}

export async function getTreatmentProtocol(actor: TreatmentProtocolActor, protocolId: string): Promise<TreatmentProtocol> {
  const { protocol, stages } = await findProtocolRows(actor, protocolId);
  if (!protocol) throw new TreatmentProtocolError(404, "protocol_not_found", "Treatment protocol not found.");
  return protocolView(protocol, stages);
}

export async function createTreatmentProtocol(actor: TreatmentProtocolActor, input: ProtocolInput): Promise<TreatmentProtocol> {
  const protocolId = crypto.randomUUID();
  const timestamp = now();
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      "INSERT INTO treatment_protocols (protocol_id, name, category, description, tooth_scope, records_canal_measurements, uses_mobility_grade, active, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(protocolId, input.name, input.category, input.description, input.toothScope, Number(input.recordsCanalMeasurements), Number(input.usesMobilityGrade), Number(input.active), timestamp, timestamp, actor.clinicUserId, actor.clinicUserId),
    ...input.stages.map((stage) => actor.clinicDatabase.prepare(
      "INSERT INTO protocol_stages (protocol_stage_id, protocol_id, stage_order, stage_name, price, active, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(crypto.randomUUID(), protocolId, stage.stageOrder, stage.stageName, stage.price, Number(stage.active), timestamp, timestamp, actor.clinicUserId, actor.clinicUserId)),
  ]);
  return getTreatmentProtocol(actor, protocolId);
}

export async function updateTreatmentProtocol(actor: TreatmentProtocolActor, protocolId: string, input: UpdateProtocolInput): Promise<TreatmentProtocol> {
  const current = await findProtocolRows(actor, protocolId);
  if (!current.protocol) throw new TreatmentProtocolError(404, "protocol_not_found", "Treatment protocol not found.");
  if (current.protocol.row_version !== input.rowVersion) throw new TreatmentProtocolError(409, "protocol_conflict", "This protocol changed elsewhere. Refresh and try again.");
  const currentIds = new Set(current.stages.map((stage) => stage.protocol_stage_id));
  const suppliedIds = new Set(input.stages.flatMap((stage) => stage.protocolStageId ? [stage.protocolStageId] : []));
  if (Array.from(suppliedIds).some((id) => !currentIds.has(id)) || current.stages.some((stage) => !suppliedIds.has(stage.protocol_stage_id))) {
    throw new TreatmentProtocolError(422, "invalid_protocol", "Keep all existing stages when editing a protocol; retire a stage instead of removing it.");
  }
  const timestamp = now();
  // This unique version lets every dependent statement prove this exact
  // header compare-and-set succeeded, even when two saves race each other.
  const nextVersion = nextRowVersion(input.rowVersion);
  const statements = [
    actor.clinicDatabase.prepare(
      "UPDATE treatment_protocols SET name = ?, category = ?, description = ?, tooth_scope = ?, records_canal_measurements = ?, uses_mobility_grade = ?, active = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = ? WHERE protocol_id = ? AND row_version = ?",
    ).bind(input.name, input.category, input.description, input.toothScope, Number(input.recordsCanalMeasurements), Number(input.usesMobilityGrade), Number(input.active), timestamp, actor.clinicUserId, nextVersion, protocolId, input.rowVersion),
    // Move orders out of the constrained range first, so a receptionist can safely reorder two stages in one save.
    actor.clinicDatabase.prepare(
      "UPDATE protocol_stages SET stage_order = stage_order + 1000, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE protocol_id = ? AND EXISTS (SELECT 1 FROM treatment_protocols WHERE protocol_id = ? AND row_version = ?)",
    ).bind(timestamp, actor.clinicUserId, protocolId, protocolId, nextVersion),
    ...input.stages.map((stage) => stage.protocolStageId
      ? actor.clinicDatabase.prepare(
        "UPDATE protocol_stages SET stage_order = ?, stage_name = ?, price = ?, active = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE protocol_stage_id = ? AND protocol_id = ? AND EXISTS (SELECT 1 FROM treatment_protocols WHERE protocol_id = ? AND row_version = ?)",
      ).bind(stage.stageOrder, stage.stageName, stage.price, Number(stage.active), timestamp, actor.clinicUserId, stage.protocolStageId, protocolId, protocolId, nextVersion)
      : actor.clinicDatabase.prepare(
        "INSERT INTO protocol_stages (protocol_stage_id, protocol_id, stage_order, stage_name, price, active, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM treatment_protocols WHERE protocol_id = ? AND row_version = ?)",
      ).bind(crypto.randomUUID(), protocolId, stage.stageOrder, stage.stageName, stage.price, Number(stage.active), timestamp, timestamp, actor.clinicUserId, actor.clinicUserId, protocolId, nextVersion)),
  ];
  const results = await actor.clinicDatabase.batch(statements);
  if (results[0].meta.changes !== 1) throw new TreatmentProtocolError(409, "protocol_conflict", "This protocol changed elsewhere. Refresh and try again.");
  return getTreatmentProtocol(actor, protocolId);
}
