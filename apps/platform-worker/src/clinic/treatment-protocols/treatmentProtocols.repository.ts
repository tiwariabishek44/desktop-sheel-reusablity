import type {
  ProtocolStageRow,
  TreatmentProtocolActor,
  TreatmentProtocolRow,
} from "./treatmentProtocols.types";

export async function listProtocolRows(actor: TreatmentProtocolActor): Promise<{
  protocols: TreatmentProtocolRow[];
  stages: ProtocolStageRow[];
}> {
  const [protocols, stages] = await Promise.all([
    actor.clinicDatabase.prepare(
      "SELECT protocol_id, name, category, description, tooth_scope, records_canal_measurements, uses_mobility_grade, active, starter_template_code, starter_pack_version, row_version FROM treatment_protocols ORDER BY active DESC, name COLLATE NOCASE",
    ).all<TreatmentProtocolRow>(),
    actor.clinicDatabase.prepare(
      "SELECT protocol_stage_id, protocol_id, stage_order, stage_name, price, active, row_version FROM protocol_stages ORDER BY protocol_id, stage_order",
    ).all<ProtocolStageRow>(),
  ]);
  return { protocols: protocols.results, stages: stages.results };
}

export async function findProtocolRows(actor: TreatmentProtocolActor, protocolId: string): Promise<{
  protocol: TreatmentProtocolRow | null;
  stages: ProtocolStageRow[];
}> {
  const protocol = await actor.clinicDatabase.prepare(
    "SELECT protocol_id, name, category, description, tooth_scope, records_canal_measurements, uses_mobility_grade, active, starter_template_code, starter_pack_version, row_version FROM treatment_protocols WHERE protocol_id = ?",
  ).bind(protocolId).first<TreatmentProtocolRow>();
  if (!protocol) return { protocol: null, stages: [] };
  const stages = await actor.clinicDatabase.prepare(
    "SELECT protocol_stage_id, protocol_id, stage_order, stage_name, price, active, row_version FROM protocol_stages WHERE protocol_id = ? ORDER BY stage_order",
  ).bind(protocolId).all<ProtocolStageRow>();
  return { protocol, stages: stages.results };
}
