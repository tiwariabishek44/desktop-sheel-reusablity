import type { StaffActor } from "./staff.types";

export const staffDocumentTypes = ["identity", "license", "contract", "certificate", "other"] as const;
export type StaffDocumentType = (typeof staffDocumentTypes)[number];
export const staffDocumentMimeTypes = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export type StaffDocumentMimeType = (typeof staffDocumentMimeTypes)[number];
export type StaffDocumentStatus = "pending" | "active" | "withdrawn" | "rejected" | "cleanup_pending";

export type StaffDocumentRow = {
  staff_document_id: string; staff_id: string; document_type: StaffDocumentType; display_filename: string;
  mime_type: string; byte_size: number; checksum: string; object_key: string; expires_on: string | null;
  status: StaffDocumentStatus; uploaded_by_clinic_user_id: string | null; created_at: string; updated_at: string; row_version: number;
};

export type StaffDocument = {
  staffDocumentId: string; staffId: string; documentType: StaffDocumentType; displayFilename: string;
  mimeType: StaffDocumentMimeType; byteSize: number; checksum: string; expiresOn: string | null;
  status: StaffDocumentStatus; createdAt: string; updatedAt: string; rowVersion: number;
};

export type UploadIntentInput = {
  documentType: StaffDocumentType; displayFilename: string; mimeType: StaffDocumentMimeType;
  byteSize: number; checksum: string; expiresOn: string | null;
};

export type StaffDocumentActor = StaffActor & { tenantId: string };
