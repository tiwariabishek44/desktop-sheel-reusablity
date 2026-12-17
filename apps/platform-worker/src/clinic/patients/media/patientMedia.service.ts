import type { TenantBoundEnv } from "../../../shared/env";
import { findPatientMediaBranch, findPatientMediaRow, listPatientMediaRows } from "./patientMedia.repository";
import {
  patientMediaAssetTypes,
  patientMediaMimeTypes,
  type PatientMediaActor,
  type PatientMediaAsset,
  type PatientMediaRow,
  type PatientMediaReplacementInput,
  type PatientMediaUploadIntentInput,
  type PatientXrayType,
} from "./patientMedia.types";

export class PatientMediaError extends Error {
  constructor(
    readonly status: 404 | 409 | 422 | 503,
    readonly code: "patient_not_found" | "patient_media_not_found" | "invalid_patient_media" | "patient_media_unavailable" | "patient_media_conflict",
    message: string,
  ) { super(message); }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const maxXrayBytes = 10 * 1024 * 1024;

function mediaView(row: PatientMediaRow): PatientMediaAsset {
  return {
    mediaAssetId: row.media_asset_id, patientId: row.patient_id, branchId: row.branch_id,
    chiefComplaintId: row.chief_complaint_id, assetType: row.asset_type,
    xrayType: row.xray_type, toothCode: row.tooth_code, clinicalNote: row.clinical_note,
    capturedOn: row.captured_on, displayFilename: row.display_filename,
    mimeType: row.mime_type as PatientMediaAsset["mimeType"], byteSize: row.byte_size,
    checksum: row.checksum, status: row.status, createdAt: row.created_at,
    updatedAt: row.updated_at, rowVersion: row.row_version, replacesMediaAssetId: row.replaces_media_asset_id,
  };
}

function validDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return datePattern.test(value) && !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function parsePatientMediaUploadIntent(value: unknown): PatientMediaUploadIntentInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PatientMediaError(422, "invalid_patient_media", "An X-ray upload description is required.");
  const input = value as Record<string, unknown>;
  const patientId = typeof input.patientId === "string" ? input.patientId : "";
  const chiefComplaintId = input.chiefComplaintId === null || input.chiefComplaintId === undefined || input.chiefComplaintId === "" ? null : input.chiefComplaintId;
  const assetType = input.assetType;
  const xrayType = input.xrayType;
  const toothCode = input.toothCode === null || input.toothCode === undefined || input.toothCode === "" ? null : input.toothCode;
  const clinicalNote = input.clinicalNote === null || input.clinicalNote === undefined || input.clinicalNote === "" ? null : input.clinicalNote;
  const capturedOn = input.capturedOn === null || input.capturedOn === undefined || input.capturedOn === "" ? null : input.capturedOn;
  const displayFilename = typeof input.displayFilename === "string" ? input.displayFilename.trim() : "";
  const mimeType = input.mimeType;
  const byteSize = input.byteSize;
  const checksum = typeof input.checksum === "string" ? input.checksum.toLowerCase() : "";
  if (!uuidPattern.test(patientId) || (chiefComplaintId !== null && (typeof chiefComplaintId !== "string" || !uuidPattern.test(chiefComplaintId))) || !(patientMediaAssetTypes as readonly string[]).includes(assetType as string) || !(["IOPA", "OPG", "CBCT", "Intraoral photo"] as const).includes(xrayType as PatientXrayType) || (toothCode !== null && (typeof toothCode !== "string" || toothCode.trim().length > 40 || /[\u0000-\u001f]/.test(toothCode))) || (clinicalNote !== null && (typeof clinicalNote !== "string" || clinicalNote.trim().length > 1000 || /[\u0000-\u001f]/.test(clinicalNote))) || (capturedOn !== null && (typeof capturedOn !== "string" || !validDate(capturedOn))) || !displayFilename || displayFilename.length > 200 || /[\u0000-\u001f]/.test(displayFilename) || !(patientMediaMimeTypes as readonly string[]).includes(mimeType as string) || !Number.isSafeInteger(byteSize) || (byteSize as number) < 1 || (byteSize as number) > maxXrayBytes || !/^[a-f0-9]{64}$/.test(checksum)) {
    throw new PatientMediaError(422, "invalid_patient_media", "X-rays must be JPG, PNG, or WebP files up to 10 MB with valid patient and file metadata.");
  }
  return { patientId, chiefComplaintId: chiefComplaintId as string | null, assetType: assetType as "xray", xrayType: xrayType as PatientXrayType, toothCode: toothCode === null ? null : (toothCode as string).trim(), clinicalNote: clinicalNote === null ? null : (clinicalNote as string).trim(), capturedOn: capturedOn as string | null, displayFilename, mimeType: mimeType as PatientMediaUploadIntentInput["mimeType"], byteSize: byteSize as number, checksum };
}

export function parsePatientMediaReplacement(value: unknown): PatientMediaReplacementInput {
  const input = parsePatientMediaUploadIntent(value);
  const rawReason = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>).reason : null;
  const reason = typeof rawReason === "string" ? rawReason.trim() : "";
  if (!reason || reason.length > 500) throw new PatientMediaError(422, "invalid_patient_media", "Provide a brief reason before replacing an X-ray.");
  return { ...input, reason };
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function audit(actor: PatientMediaActor, action: string, mediaAssetId: string, requestId: string, metadata: Record<string, unknown>, timestamp: string): D1PreparedStatement {
  return actor.clinicDatabase.prepare(
    "INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'patient_media_asset', ?, ?, ?, ?)",
  ).bind(crypto.randomUUID(), actor.clinicUserId, action, mediaAssetId, requestId, JSON.stringify(metadata), timestamp);
}

async function requirePatientMediaTarget(actor: PatientMediaActor, patientId: string, chiefComplaintId: string | null): Promise<string> {
  if (!uuidPattern.test(patientId) || (chiefComplaintId && !uuidPattern.test(chiefComplaintId))) throw new PatientMediaError(404, "patient_not_found", "Patient record not found.");
  const branchId = await findPatientMediaBranch(actor, patientId, chiefComplaintId);
  if (!branchId) throw new PatientMediaError(404, "patient_not_found", "Patient record or case not found.");
  return branchId;
}

export async function listPatientMedia(actor: PatientMediaActor, patientId: string, chiefComplaintId: string | null): Promise<PatientMediaAsset[]> {
  await requirePatientMediaTarget(actor, patientId, chiefComplaintId);
  return (await listPatientMediaRows(actor, patientId, chiefComplaintId)).map(mediaView);
}

export async function createPatientMediaUploadIntent(actor: PatientMediaActor, _env: TenantBoundEnv, input: PatientMediaUploadIntentInput, requestId: string, replacesMediaAssetId: string | null = null, uploadOrigin = "") {
  const branchId = await requirePatientMediaTarget(actor, input.patientId, input.chiefComplaintId);
  const mediaAssetId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const objectKey = `tenants/${actor.tenantId}/patients/${input.patientId}/media/${mediaAssetId}/original`;
  const uploadHeaders = { "content-type": input.mimeType };
  const uploadUrl = `${uploadOrigin}/v1/patient-media/${mediaAssetId}/content`;
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      "INSERT INTO patient_media_assets (media_asset_id, patient_id, branch_id, chief_complaint_id, asset_type, xray_type, tooth_code, clinical_note, captured_on, display_filename, mime_type, byte_size, checksum, object_key, status, uploaded_by_clinic_user_id, replaces_media_asset_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)",
    ).bind(mediaAssetId, input.patientId, branchId, input.chiefComplaintId, input.assetType, input.xrayType, input.toothCode, input.clinicalNote, input.capturedOn, input.displayFilename, input.mimeType, input.byteSize, input.checksum, objectKey, actor.clinicUserId, replacesMediaAssetId, timestamp, timestamp),
    audit(actor, replacesMediaAssetId ? "patient_media_replacement_intended" : "patient_media_upload_intended", mediaAssetId, requestId, { patientId: input.patientId, chiefComplaintId: input.chiefComplaintId, assetType: input.assetType, xrayType: input.xrayType, toothCode: input.toothCode, byteSize: input.byteSize, replacesMediaAssetId }, timestamp),
  ]);
  return { media: { mediaAssetId, patientId: input.patientId, branchId, chiefComplaintId: input.chiefComplaintId, assetType: input.assetType, xrayType: input.xrayType, toothCode: input.toothCode, clinicalNote: input.clinicalNote, capturedOn: input.capturedOn, displayFilename: input.displayFilename, mimeType: input.mimeType, byteSize: input.byteSize, checksum: input.checksum, status: "pending" as const, createdAt: timestamp, updatedAt: timestamp, rowVersion: 1, replacesMediaAssetId }, uploadUrl, uploadHeaders, expiresInSeconds: 300 };
}

export async function createPatientMediaReplacementIntent(actor: PatientMediaActor, env: TenantBoundEnv, mediaAssetId: string, input: PatientMediaReplacementInput, requestId: string, uploadOrigin = "") {
  const original = await requireMedia(actor, mediaAssetId);
  if (original.status !== "active" || original.patient_id !== input.patientId || original.chief_complaint_id !== input.chiefComplaintId) throw new PatientMediaError(409, "patient_media_conflict", "Only the active X-ray for the same patient and case can be replaced.");
  return createPatientMediaUploadIntent(actor, env, input, requestId, mediaAssetId, uploadOrigin);
}

async function requireMedia(actor: PatientMediaActor, mediaAssetId: string): Promise<PatientMediaRow> {
  if (!uuidPattern.test(mediaAssetId)) throw new PatientMediaError(404, "patient_media_not_found", "X-ray record not found.");
  const media = await findPatientMediaRow(actor, mediaAssetId);
  if (!media) throw new PatientMediaError(404, "patient_media_not_found", "X-ray record not found.");
  return media;
}

export async function finalisePatientMedia(actor: PatientMediaActor, env: TenantBoundEnv, mediaAssetId: string, requestId: string): Promise<PatientMediaAsset> {
  const media = await requireMedia(actor, mediaAssetId);
  if (media.status !== "pending") throw new PatientMediaError(409, "patient_media_conflict", "This X-ray is not awaiting upload finalisation.");
  const object = await env.PRIVATE_BUCKET.head(media.object_key);
  if (!object || object.size !== media.byte_size || object.httpMetadata?.contentType !== media.mime_type || object.customMetadata?.checksum !== media.checksum) throw new PatientMediaError(409, "patient_media_conflict", "The uploaded X-ray could not be verified. Upload a new file.");
  const timestamp = new Date().toISOString();
  const statements = [
    actor.clinicDatabase.prepare("UPDATE patient_media_assets SET status = 'active', updated_at = ?, row_version = row_version + 1 WHERE media_asset_id = ? AND status = 'pending' AND row_version = ?").bind(timestamp, mediaAssetId, media.row_version),
    ...(media.replaces_media_asset_id ? [actor.clinicDatabase.prepare("UPDATE patient_media_assets SET status = 'withdrawn', updated_at = ?, row_version = row_version + 1 WHERE media_asset_id = ? AND status = 'active'").bind(timestamp, media.replaces_media_asset_id)] : []),
    audit(actor, media.replaces_media_asset_id ? "patient_media_replacement_finalised" : "patient_media_upload_finalised", mediaAssetId, requestId, { patientId: media.patient_id, byteSize: media.byte_size, etag: object.httpEtag, replacesMediaAssetId: media.replaces_media_asset_id }, timestamp),
  ];
  const result = await actor.clinicDatabase.batch(statements);
  if (result[0].meta.changes !== 1) throw new PatientMediaError(409, "patient_media_conflict", "This X-ray changed. Refresh and try again.");
  if (media.replaces_media_asset_id && result[1].meta.changes !== 1) throw new PatientMediaError(409, "patient_media_conflict", "The X-ray being replaced changed. Refresh and try again.");
  return { ...mediaView(media), status: "active", updatedAt: timestamp, rowVersion: media.row_version + 1 };
}

export async function uploadPatientMediaContent(actor: PatientMediaActor, env: TenantBoundEnv, mediaAssetId: string, request: Request, requestId: string): Promise<void> {
  const media = await requireMedia(actor, mediaAssetId);
  if (media.status !== "pending") throw new PatientMediaError(409, "patient_media_conflict", "This X-ray is not awaiting an upload.");
  const mimeType = request.headers.get("content-type")?.split(";", 1)[0]?.trim();
  const declaredSize = request.headers.get("content-length");
  if (mimeType !== media.mime_type || (declaredSize && Number(declaredSize) !== media.byte_size)) throw new PatientMediaError(422, "invalid_patient_media", "The uploaded X-ray does not match its approved metadata.");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength !== media.byte_size || bytes.byteLength > maxXrayBytes || await sha256(bytes) !== media.checksum) throw new PatientMediaError(422, "invalid_patient_media", "The uploaded X-ray does not match its approved size or checksum.");
  await env.PRIVATE_BUCKET.put(media.object_key, bytes, { httpMetadata: { contentType: media.mime_type }, customMetadata: { checksum: media.checksum, tenantId: actor.tenantId, assetKind: "patient_xray" } });
  await audit(actor, "patient_media_bytes_uploaded", mediaAssetId, requestId, { patientId: media.patient_id, byteSize: media.byte_size }, new Date().toISOString()).run();
}

export async function viewPatientMedia(actor: PatientMediaActor, env: TenantBoundEnv, mediaAssetId: string, requestId: string) {
  const media = await requireMedia(actor, mediaAssetId);
  if (media.status !== "active") throw new PatientMediaError(409, "patient_media_conflict", "This X-ray is not available to view.");
  const object = await env.PRIVATE_BUCKET.get(media.object_key);
  if (!object || object.size !== media.byte_size) throw new PatientMediaError(409, "patient_media_conflict", "The private X-ray object is unavailable.");
  await audit(actor, "patient_media_viewed", mediaAssetId, requestId, { patientId: media.patient_id }, new Date().toISOString()).run();
  return { body: object.body, mimeType: media.mime_type, displayFilename: media.display_filename, etag: object.httpEtag };
}

export async function withdrawPatientMedia(actor: PatientMediaActor, mediaAssetId: string, reason: unknown, requestId: string): Promise<void> {
  const media = await requireMedia(actor, mediaAssetId);
  const cleanReason = typeof reason === "string" ? reason.trim() : "";
  if (!cleanReason || cleanReason.length > 500) throw new PatientMediaError(422, "invalid_patient_media", "Provide a brief reason before withdrawing an X-ray.");
  if (media.status !== "active") throw new PatientMediaError(409, "patient_media_conflict", "Only active X-rays can be withdrawn.");
  const timestamp = new Date().toISOString();
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare("UPDATE patient_media_assets SET status = 'withdrawn', updated_at = ?, row_version = row_version + 1 WHERE media_asset_id = ? AND status = 'active' AND row_version = ?").bind(timestamp, mediaAssetId, media.row_version),
    audit(actor, "patient_media_withdrawn", mediaAssetId, requestId, { patientId: media.patient_id, reason: cleanReason }, timestamp),
  ]);
  if (result[0].meta.changes !== 1) throw new PatientMediaError(409, "patient_media_conflict", "This X-ray changed. Refresh and try again.");
}
