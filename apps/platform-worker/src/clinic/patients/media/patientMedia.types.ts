import type { ClinicActor } from "../../auth/clinicAuth.types";

export const patientMediaAssetTypes = ["xray"] as const;
export type PatientMediaAssetType = (typeof patientMediaAssetTypes)[number];
export const patientMediaMimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export type PatientMediaMimeType = (typeof patientMediaMimeTypes)[number];
export type PatientMediaStatus = "pending" | "active" | "withdrawn" | "rejected" | "cleanup_pending";
export type PatientXrayType = "IOPA" | "OPG" | "CBCT" | "Intraoral photo";

export type PatientMediaActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId" | "tenantId">;

export type PatientMediaRow = {
  media_asset_id: string;
  patient_id: string;
  branch_id: string;
  chief_complaint_id: string | null;
  asset_type: PatientMediaAssetType;
  xray_type: PatientXrayType | null;
  tooth_code: string | null;
  clinical_note: string | null;
  captured_on: string | null;
  display_filename: string;
  mime_type: string;
  byte_size: number;
  checksum: string;
  object_key: string;
  status: PatientMediaStatus;
  uploaded_by_clinic_user_id: string | null;
  replaces_media_asset_id: string | null;
  created_at: string;
  updated_at: string;
  row_version: number;
};

export type PatientMediaAsset = {
  mediaAssetId: string;
  patientId: string;
  branchId: string;
  chiefComplaintId: string | null;
  assetType: PatientMediaAssetType;
  xrayType: PatientXrayType | null;
  toothCode: string | null;
  clinicalNote: string | null;
  capturedOn: string | null;
  displayFilename: string;
  mimeType: PatientMediaMimeType;
  byteSize: number;
  checksum: string;
  status: PatientMediaStatus;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
  replacesMediaAssetId: string | null;
};

export type PatientMediaUploadIntentInput = {
  patientId: string;
  chiefComplaintId: string | null;
  assetType: "xray";
  xrayType: PatientXrayType;
  toothCode: string | null;
  clinicalNote: string | null;
  capturedOn: string | null;
  displayFilename: string;
  mimeType: PatientMediaMimeType;
  byteSize: number;
  checksum: string;
};

export type PatientMediaReplacementInput = PatientMediaUploadIntentInput & { reason: string };
