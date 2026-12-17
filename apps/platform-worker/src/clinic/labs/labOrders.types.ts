import type { ClinicActor } from "../auth/clinicAuth.types";

export const labOrderStatuses = ["pending_assignment", "sent", "received", "fitted", "cancelled"] as const;
export type LabOrderStatus = (typeof labOrderStatuses)[number];

export type LabOrderRow = {
  lab_order_id: string; patient_id: string; patient_number: string; patient_name: string; chief_complaint_id: string;
  supplier_id: string | null; lab_name_snapshot: string | null; lab_work_name: string; tooth_scope: string | null; shade: string | null;
  requested_on: string | null; sent_on: string | null; received_on: string | null; fitted_on: string | null; status: LabOrderStatus;
  clinical_note: string | null; reception_note: string | null; created_at: string; updated_at: string;
  created_by_clinic_user_id: string; updated_by_clinic_user_id: string; row_version: number;
};

export type ClinicLabOrder = {
  labOrderId: string; patientId: string; patientNumber: string; patientName: string; chiefComplaintId: string;
  supplierId: string | null; labNameSnapshot: string | null; labWorkName: string; toothScope: string | null; shade: string | null;
  requestedOn: string | null; sentOn: string | null; receivedOn: string | null; fittedOn: string | null; status: LabOrderStatus;
  clinicalNote: string | null; receptionNote: string | null; createdAt: string; updatedAt: string; rowVersion: number;
};

/** Legacy receptionist/admin direct entry. New doctor requests use LabRequestCreateInput. */
export type LabOrderCreateInput = {
  patientId: string; chiefComplaintId: string; supplierId: string; labWorkName: string; toothScope: string | null; shade: string | null;
  requestedOn: string; sentOn: string | null; receivedOn: string | null; fittedOn: string | null;
  status: Exclude<LabOrderStatus, "pending_assignment">; note: string | null;
};

export type LabRequestCreateInput = {
  patientId: string; chiefComplaintId: string; labWorkName: string; toothScope: string | null; shade: string | null; clinicalNote: string | null;
};

export type LabOrderAssignmentInput = {
  supplierId: string; labWorkName: string; toothScope: string | null; shade: string | null;
  sentOn: string; receptionNote: string | null; expectedRowVersion: number;
};

/** Reception can progress or annotate an assigned request, but cannot rewrite clinical details. */
export type LabOrderUpdateInput = {
  expectedRowVersion: number; status?: LabOrderStatus; clearAssignment?: boolean; receivedOn?: string | null; fittedOn?: string |null; receptionNote?: string | null;
};

export type LabOrderActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type LabOrderCommand = { idempotencyKey: string; requestId: string };
export type LabOrderCommandReceiptRow = { request_fingerprint: string; response_json: string; status_code: number };
