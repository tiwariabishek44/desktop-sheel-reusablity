import type { TenantBoundEnv } from "../../shared/env";
import { findStaffDocumentRow, listStaffDocumentRows, staffExists } from "./staffDocuments.repository";
import {
  staffDocumentTypes,
  staffDocumentMimeTypes,
  type StaffDocument,
  type StaffDocumentActor,
  type StaffDocumentRow,
  type UploadIntentInput,
} from "./staffDocuments.types";

export class StaffDocumentError extends Error {
  constructor(
    readonly status: 404 | 409 | 422 | 503,
    readonly code: "staff_not_found" | "staff_document_not_found" | "invalid_staff_document" | "staff_document_unavailable" | "staff_document_conflict",
    message: string,
  ) { super(message); }
}

const documentIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const maxStaffDocumentBytes = 25 * 1024 * 1024;

function documentView(row: StaffDocumentRow): StaffDocument {
  return {
    staffDocumentId: row.staff_document_id, staffId: row.staff_id, documentType: row.document_type,
    displayFilename: row.display_filename, mimeType: row.mime_type as StaffDocument["mimeType"], byteSize: row.byte_size,
    checksum: row.checksum, expiresOn: row.expires_on, status: row.status,
    createdAt: row.created_at, updatedAt: row.updated_at, rowVersion: row.row_version,
  };
}

function validDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return datePattern.test(value) && !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function parseUploadIntent(value: unknown): UploadIntentInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new StaffDocumentError(422, "invalid_staff_document", "A staff document description is required.");
  const record = value as Record<string, unknown>;
  const documentType = record.documentType;
  const displayFilename = typeof record.displayFilename === "string" ? record.displayFilename.trim() : "";
  const mimeType = record.mimeType;
  const byteSize = record.byteSize;
  const checksum = typeof record.checksum === "string" ? record.checksum.toLowerCase() : "";
  const expiresOn = record.expiresOn === null || record.expiresOn === undefined || record.expiresOn === "" ? null : record.expiresOn;
  if (!(staffDocumentTypes as readonly string[]).includes(documentType as string) || !displayFilename || displayFilename.length > 200 || /[\u0000-\u001f]/.test(displayFilename) || !(staffDocumentMimeTypes as readonly string[]).includes(mimeType as string) || !Number.isSafeInteger(byteSize) || (byteSize as number) < 1 || (byteSize as number) > maxStaffDocumentBytes || !/^[a-f0-9]{64}$/.test(checksum) || (expiresOn !== null && (typeof expiresOn !== "string" || !validDate(expiresOn)))) {
    throw new StaffDocumentError(422, "invalid_staff_document", "Staff documents must be PDF, PNG, JPG, or WebP files up to 25 MB with valid metadata.");
  }
  return { documentType: documentType as UploadIntentInput["documentType"], displayFilename, mimeType: mimeType as UploadIntentInput["mimeType"], byteSize: byteSize as number, checksum, expiresOn: expiresOn as string | null };
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function requireStaff(actor: StaffDocumentActor, staffId: string): Promise<void> {
  if (!documentIdPattern.test(staffId) || !await staffExists(actor, staffId)) throw new StaffDocumentError(404, "staff_not_found", "Staff profile not found.");
}

function auditStatement(actor: StaffDocumentActor, action: string, recordId: string, requestId: string, metadata: Record<string, unknown>, timestamp: string) {
  return actor.clinicDatabase.prepare(
    "INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'staff_document', ?, ?, ?, ?)",
  ).bind(crypto.randomUUID(), actor.clinicUserId, action, recordId, requestId, JSON.stringify(metadata), timestamp);
}

export async function listStaffDocuments(actor: StaffDocumentActor, staffId: string): Promise<StaffDocument[]> {
  await requireStaff(actor, staffId);
  return (await listStaffDocumentRows(actor, staffId)).map(documentView);
}

export async function createUploadIntent(actor: StaffDocumentActor, _env: TenantBoundEnv, staffId: string, input: UploadIntentInput, requestId: string, uploadOrigin = "") {
  await requireStaff(actor, staffId);
  const documentId = crypto.randomUUID();
  const objectKey = `tenants/${actor.tenantId}/staff/${staffId}/documents/${documentId}/original`;
  const timestamp = new Date().toISOString();
  const uploadUrl = `${uploadOrigin}/v1/clinic/staff/${staffId}/documents/${documentId}/content`;
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      "INSERT INTO staff_documents (staff_document_id, staff_id, document_type, display_filename, mime_type, byte_size, checksum, object_key, expires_on, status, uploaded_by_clinic_user_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
    ).bind(documentId, staffId, input.documentType, input.displayFilename, input.mimeType, input.byteSize, input.checksum, objectKey, input.expiresOn, actor.clinicUserId, timestamp, timestamp),
    auditStatement(actor, "staff_document_upload_intended", documentId, requestId, { documentType: input.documentType, byteSize: input.byteSize }, timestamp),
  ]);
  return { document: { staffDocumentId: documentId, staffId, documentType: input.documentType, displayFilename: input.displayFilename, mimeType: input.mimeType, byteSize: input.byteSize, checksum: input.checksum, expiresOn: input.expiresOn, status: "pending" as const, createdAt: timestamp, updatedAt: timestamp, rowVersion: 1 }, uploadUrl, uploadHeaders: { "content-type": input.mimeType }, expiresInSeconds: 300 };
}

export async function uploadStaffDocumentContent(actor: StaffDocumentActor, env: TenantBoundEnv, staffId: string, documentId: string, request: Request, requestId: string): Promise<void> {
  await requireStaff(actor, staffId);
  const document = await findStaffDocumentRow(actor, staffId, documentId);
  if (!document) throw new StaffDocumentError(404, "staff_document_not_found", "Staff document not found.");
  if (document.status !== "pending") throw new StaffDocumentError(409, "staff_document_conflict", "This staff document is not awaiting an upload.");
  const mimeType = request.headers.get("content-type")?.split(";", 1)[0]?.trim();
  const declaredSize = request.headers.get("content-length");
  if (mimeType !== document.mime_type || (declaredSize && Number(declaredSize) !== document.byte_size)) throw new StaffDocumentError(422, "invalid_staff_document", "The uploaded document does not match its approved metadata.");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength !== document.byte_size || bytes.byteLength > maxStaffDocumentBytes || await sha256(bytes) !== document.checksum) throw new StaffDocumentError(422, "invalid_staff_document", "The uploaded document does not match its approved size or checksum.");
  await env.PRIVATE_BUCKET.put(document.object_key, bytes, { httpMetadata: { contentType: document.mime_type }, customMetadata: { checksum: document.checksum, tenantId: actor.tenantId, assetKind: "staff_document" } });
  await auditStatement(actor, "staff_document_bytes_uploaded", documentId, requestId, { staffId, byteSize: document.byte_size }, new Date().toISOString()).run();
}

export async function finaliseStaffDocument(actor: StaffDocumentActor, env: TenantBoundEnv, staffId: string, documentId: string, requestId: string): Promise<StaffDocument> {
  await requireStaff(actor, staffId);
  if (!documentIdPattern.test(documentId)) throw new StaffDocumentError(404, "staff_document_not_found", "Staff document not found.");
  const document = await findStaffDocumentRow(actor, staffId, documentId);
  if (!document) throw new StaffDocumentError(404, "staff_document_not_found", "Staff document not found.");
  if (document.status !== "pending") throw new StaffDocumentError(409, "staff_document_conflict", "This staff document is not awaiting upload finalisation.");
  const object = await env.PRIVATE_BUCKET.head(document.object_key);
  if (!object || object.size !== document.byte_size || object.httpMetadata?.contentType !== document.mime_type || object.customMetadata?.checksum !== document.checksum) {
    throw new StaffDocumentError(409, "staff_document_conflict", "The uploaded document could not be verified. Upload a new file.");
  }
  const timestamp = new Date().toISOString();
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare("UPDATE staff_documents SET status = 'active', updated_at = ?, row_version = row_version + 1 WHERE staff_document_id = ? AND staff_id = ? AND status = 'pending' AND row_version = ?").bind(timestamp, documentId, staffId, document.row_version),
    auditStatement(actor, "staff_document_upload_finalised", documentId, requestId, { byteSize: document.byte_size, etag: object.httpEtag }, timestamp),
  ]);
  if (result[0].meta.changes !== 1) throw new StaffDocumentError(409, "staff_document_conflict", "This staff document changed. Refresh and try again.");
  return { ...documentView(document), status: "active", updatedAt: timestamp, rowVersion: document.row_version + 1 };
}

export async function downloadStaffDocument(actor: StaffDocumentActor, env: TenantBoundEnv, staffId: string, documentId: string, requestId: string) {
  await requireStaff(actor, staffId);
  const document = await findStaffDocumentRow(actor, staffId, documentId);
  if (!document || document.status !== "active") throw new StaffDocumentError(404, "staff_document_not_found", "Staff document not found.");
  const object = await env.PRIVATE_BUCKET.get(document.object_key);
  if (!object || object.size !== document.byte_size) throw new StaffDocumentError(409, "staff_document_conflict", "The private document object is unavailable.");
  await actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, 'staff_document_download_granted', 'staff_document', ?, ?, '{}', ?)").bind(crypto.randomUUID(), actor.clinicUserId, documentId, requestId, new Date().toISOString()).run();
  return { body: object.body, mimeType: document.mime_type, displayFilename: document.display_filename, etag: object.httpEtag };
}

export async function withdrawStaffDocument(actor: StaffDocumentActor, staffId: string, documentId: string, reason: unknown, requestId: string): Promise<void> {
  await requireStaff(actor, staffId);
  const withdrawalReason = typeof reason === "string" ? reason.trim() : "";
  const document = await findStaffDocumentRow(actor, staffId, documentId);
  if (!document || document.status !== "active") throw new StaffDocumentError(404, "staff_document_not_found", "Staff document not found.");
  if (!withdrawalReason || withdrawalReason.length > 500) throw new StaffDocumentError(422, "invalid_staff_document", "A short withdrawal reason is required.");
  const timestamp = new Date().toISOString();
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare("UPDATE staff_documents SET status = 'withdrawn', updated_at = ?, row_version = row_version + 1 WHERE staff_document_id = ? AND staff_id = ? AND status = 'active' AND row_version = ?").bind(timestamp, documentId, staffId, document.row_version),
    auditStatement(actor, "staff_document_withdrawn", documentId, requestId, { reason: withdrawalReason }, timestamp),
  ]);
  if (result[0].meta.changes !== 1) throw new StaffDocumentError(409, "staff_document_conflict", "This staff document changed. Refresh and try again.");
}
