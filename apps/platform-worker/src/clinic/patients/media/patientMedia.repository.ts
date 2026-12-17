import type { PatientMediaActor, PatientMediaRow } from "./patientMedia.types";

const mediaColumns = `media_asset_id, patient_id, branch_id, chief_complaint_id, asset_type, captured_on,
  xray_type, tooth_code, clinical_note, display_filename, mime_type, byte_size, checksum, object_key, status, uploaded_by_clinic_user_id,
  created_at, updated_at, row_version, replaces_media_asset_id`;

export async function findPatientMediaBranch(actor: PatientMediaActor, patientId: string, chiefComplaintId: string | null): Promise<string | null> {
  const patient = await actor.clinicDatabase.prepare(
    "SELECT registration_branch_id FROM patients WHERE patient_id = ? AND status = 'active'",
  ).bind(patientId).first<{ registration_branch_id: string }>();
  if (!patient) return null;
  if (!chiefComplaintId) return patient.registration_branch_id;
  const complaint = await actor.clinicDatabase.prepare(
    "SELECT 1 FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ?",
  ).bind(chiefComplaintId, patientId).first();
  return complaint ? patient.registration_branch_id : null;
}

export async function findPatientMediaRow(actor: PatientMediaActor, mediaAssetId: string): Promise<PatientMediaRow | null> {
  return actor.clinicDatabase.prepare(`SELECT ${mediaColumns} FROM patient_media_assets WHERE media_asset_id = ?`).bind(mediaAssetId).first<PatientMediaRow>();
}

export async function listPatientMediaRows(actor: PatientMediaActor, patientId: string, chiefComplaintId: string | null): Promise<PatientMediaRow[]> {
  const result = chiefComplaintId
    ? await actor.clinicDatabase.prepare(`SELECT ${mediaColumns} FROM patient_media_assets WHERE patient_id = ? AND chief_complaint_id = ? AND status = 'active' ORDER BY captured_on DESC, created_at DESC`).bind(patientId, chiefComplaintId).all<PatientMediaRow>()
    : await actor.clinicDatabase.prepare(`SELECT ${mediaColumns} FROM patient_media_assets WHERE patient_id = ? AND status = 'active' ORDER BY captured_on DESC, created_at DESC`).bind(patientId).all<PatientMediaRow>();
  return result.results;
}
