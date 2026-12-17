import type { Env } from '../../shared/env';
import { fail, json } from '../../shared/http';
import type { PlatformActor } from '../auth/platformAuth';
import { hash, hashBytes, idempotentReplay, now } from '../platformSupport';

const types: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain', csv: 'text/csv',
};
type Row = { document_id: string; title: string; filename: string; mime_type: string; byte_size: number; created_at: string; object_key: string };
const display = (row: Row) => ({ documentId: row.document_id, title: row.title, filename: row.filename, mimeType: row.mime_type, byteSize: row.byte_size, createdAt: row.created_at });

export async function listDocuments(request: Request, env: Env, tenantId: string) {
  const tenant = await env.CONTROL_DB.prepare('SELECT tenant_id FROM tenants WHERE tenant_id = ?').bind(tenantId).first();
  if (!tenant) return fail(request, env, 404, 'tenant_not_found', 'Tenant not found.');
  const rows = await env.CONTROL_DB.prepare('SELECT document_id, title, filename, mime_type, byte_size, created_at FROM tenant_documents WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 500').bind(tenantId).all<Row>();
  return json({ documents: rows.results.map(display) }, request, env);
}

export async function uploadDocument(request: Request, env: Env, actor: PlatformActor, tenantId: string) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 7_100_000) return fail(request, env, 413, 'file_too_large', 'The file must be no larger than 5 MB.');
  let input: Record<string, unknown>;
  try {
    if (!request.body) throw new Error('missing body');
    const reader = request.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
    try {
      for (;;) {
        const part = await reader.read(); if (part.done) break;
        size += part.value.byteLength;
        if (size > 7_100_000) { await reader.cancel(); return fail(request, env, 413, 'file_too_large', 'The file must be no larger than 5 MB.'); }
        chunks.push(part.value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)) as Record<string, unknown>;
  } catch { return fail(request, env, 422, 'invalid_request', 'Document data is required.'); }
  const key = request.headers.get('idempotency-key');
  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  const filename = typeof input?.filename === 'string' ? input.filename.trim() : '';
  const base64 = typeof input?.base64 === 'string' ? input.base64 : '';
  const extension = filename.split('.').pop()?.toLowerCase() || '';
  const mimeType = types[extension];
  if (!key || key.length > 128 || !title || title.length > 140 || !filename || filename.length > 180 || /[\\/\x00-\x1f\x7f]/.test(filename) || !mimeType || !base64 || base64.length > 6_666_668 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) return fail(request, env, 422, 'invalid_document', 'Provide a title and a supported file up to 5 MB.');
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0)); } catch { return fail(request, env, 422, 'invalid_document', 'The file data is invalid.'); }
  if (!bytes.length || bytes.length > 5_000_000) return fail(request, env, 422, 'invalid_document', 'The file must be no larger than 5 MB.');
  const checksum = await hashBytes(bytes), fingerprint = await hash({ tenantId, title, filename, mimeType, checksum });
  const replay = await idempotentReplay(env, actor.firebaseUid, 'platform.tenant.document.upload', key, fingerprint);
  if (replay === 'conflict') return fail(request, env, 409, 'idempotency_conflict', 'This upload key was used for a different document.');
  if (replay) return json(replay.response, request, env, replay.status);
  if (!await env.CONTROL_DB.prepare('SELECT tenant_id FROM tenants WHERE tenant_id = ?').bind(tenantId).first()) return fail(request, env, 404, 'tenant_not_found', 'Tenant not found.');
  const documentId = crypto.randomUUID(), createdAt = now(), objectKey = `tenants/${tenantId}/documents/${documentId}/original`;
  await env.PRIVATE_BUCKET.put(objectKey, bytes, { httpMetadata: { contentType: mimeType }, customMetadata: { tenantId, checksum } });
  const response = { document: { documentId, title, filename, mimeType, byteSize: bytes.length, createdAt } };
  await env.CONTROL_DB.batch([
      env.CONTROL_DB.prepare('INSERT INTO tenant_documents (document_id, tenant_id, title, filename, mime_type, byte_size, checksum, object_key, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(documentId, tenantId, title, filename, mimeType, bytes.length, checksum, objectKey, createdAt, actor.firebaseUid),
      env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_document_uploaded', ?, ?, ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ documentId, mimeType, byteSize: bytes.length }), createdAt),
      env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.tenant.document.upload', ?, ?, ?, 201, ?)").bind(actor.firebaseUid, key, fingerprint, JSON.stringify(response), createdAt),
  ]);
  return json(response, request, env, 201);
}

export async function readDocument(request: Request, env: Env, tenantId: string, documentId: string) {
  const row = await env.CONTROL_DB.prepare('SELECT document_id, title, filename, mime_type, byte_size, created_at, object_key FROM tenant_documents WHERE tenant_id = ? AND document_id = ?').bind(tenantId, documentId).first<Row>();
  if (!row) return fail(request, env, 404, 'document_not_found', 'Document not found.');
  const file = await env.PRIVATE_BUCKET.get(row.object_key);
  if (!file) return fail(request, env, 404, 'file_not_found', 'The document file is unavailable.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length !== row.byte_size || bytes.length > 5_000_000) return fail(request, env, 500, 'file_invalid', 'The document file is unavailable.');
  let binary = ''; for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...Array.from(bytes.subarray(offset, offset + 0x8000)));
  return json({ document: display(row), base64: btoa(binary) }, request, env);
}
