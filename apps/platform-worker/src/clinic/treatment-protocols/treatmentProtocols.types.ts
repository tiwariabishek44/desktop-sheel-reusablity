import type { ClinicActor } from "../auth/clinicAuth.types";

export const treatmentScopes = ["tooth", "arch", "full_mouth"] as const;
export type TreatmentScope = (typeof treatmentScopes)[number];

export type ProtocolStage = {
  protocolStageId: string;
  stageOrder: number;
  stageName: string;
  price: number;
  active: boolean;
  rowVersion: number;
};

export type TreatmentProtocol = {
  protocolId: string;
  name: string;
  category: string;
  description: string | null;
  toothScope: TreatmentScope;
  recordsCanalMeasurements: boolean;
  usesMobilityGrade: boolean;
  active: boolean;
  starterTemplateCode: string | null;
  starterPackVersion: string | null;
  rowVersion: number;
  totalPrice: number;
  stages: ProtocolStage[];
};

export type ProtocolInput = {
  name: string;
  category: string;
  description: string | null;
  toothScope: TreatmentScope;
  recordsCanalMeasurements: boolean;
  usesMobilityGrade: boolean;
  active: boolean;
  stages: Array<{
    protocolStageId?: string;
    stageOrder: number;
    stageName: string;
    price: number;
    active: boolean;
  }>;
};

export type UpdateProtocolInput = ProtocolInput & { rowVersion: number };

export type TreatmentProtocolActor = Pick<ClinicActor, "clinicUserId" | "clinicDatabase">;

export type TreatmentProtocolRow = {
  protocol_id: string;
  name: string;
  category: string;
  description: string | null;
  tooth_scope: TreatmentScope;
  records_canal_measurements: number;
  uses_mobility_grade: number;
  active: number;
  starter_template_code: string | null;
  starter_pack_version: string | null;
  row_version: number;
};

export type ProtocolStageRow = {
  protocol_stage_id: string;
  protocol_id: string;
  stage_order: number;
  stage_name: string;
  price: number;
  active: number;
  row_version: number;
};
