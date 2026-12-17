import type { StaffDocumentRow } from "./staffDocuments.types";
import type { StaffDocumentActor } from "./staffDocuments.types";

const columns = `staff_document_id, staff_id, document_type, display_filename, mime_type, byte_size,
  checksum, object_key, expires_on, status, uploaded_by_clinic_user_id, created_at, updated_at, row_version`;

export async function staffExists(actor: StaffDocumentActor, staffId: string): Promise<boolean> {
  return Boolean(await actor.clinicDatabase.prepare("SELECT 1 FROM staff_profiles WHERE staff_id = ?").bind(staffId).first());
}

export async function listStaffDocumentRows(actor: StaffDocumentActor, staffId: string): Promise<StaffDocumentRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM staff_documents WHERE staff_id = ? AND status = 'active' ORDER BY created_at DESC`,
  ).bind(staffId).all<StaffDocumentRow>();
  return result.results;
}

export async function findStaffDocumentRow(actor: StaffDocumentActor, staffId: string, documentId: string): Promise<StaffDocumentRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM staff_documents WHERE staff_id = ? AND staff_document_id = ?`,
  ).bind(staffId, documentId).first<StaffDocumentRow>();
}
