import type { TenantBoundEnv } from "../../shared/env";
import { corsHeaders, fail, json } from "../../shared/http";
import { ClinicCommandError, idempotencyKey, idempotentClinicCommand } from "../../shared/clinicCommands";
import { ClinicAuthorizationError, resolveClinicActor } from "../auth/clinicAuth.service";
import { requireClinicCapability } from "../auth/clinicAccess";
import { createUploadIntent, downloadStaffDocument, finaliseStaffDocument, listStaffDocuments, parseUploadIntent, StaffDocumentError, uploadStaffDocumentContent, withdrawStaffDocument } from "./staffDocuments.service";

const pathPattern = /^\/v1\/clinic\/staff\/([0-9a-f-]{36})\/documents(?:\/([0-9a-f-]{36})(?:\/(content|finalise|download|withdraw))?)?$/i;
const body = async (request: Request): Promise<unknown> => request.json().catch(() => null);
const requestId = () => crypto.randomUUID();

function responseError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof ClinicCommandError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof StaffDocumentError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "staff_document_unavailable", "Staff documents are temporarily unavailable. Please try again later.");
}

export async function staffDocumentsRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  const match = new URL(request.url).pathname.match(pathPattern);
  if (!match) return fail(request, env, 404, "not_found", "Route not found.");
  const [, staffId, documentId, action] = match;
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "staff.manage");
    if (request.method === "GET" && !documentId) return json({ documents: await listStaffDocuments(actor, staffId) }, request, env);
    if (request.method === "POST" && !documentId) {
      const input = parseUploadIntent(await body(request));
      const uploadIntent = await idempotentClinicCommand(actor, `clinic.staff_document.intent.${staffId}`, idempotencyKey(request), input, () => createUploadIntent(actor, env, staffId, input, requestId(), new URL(request.url).origin));
      return json({ uploadIntent }, request, env, 201);
    }
    if (request.method === "PUT" && documentId && action === "content") {
      await uploadStaffDocumentContent(actor, env, staffId, documentId, request, requestId());
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (request.method === "POST" && documentId && action === "finalise") {
      const document = await idempotentClinicCommand(actor, `clinic.staff_document.finalise.${documentId}`, idempotencyKey(request), { staffId, documentId }, () => finaliseStaffDocument(actor, env, staffId, documentId, requestId()));
      return json({ document }, request, env);
    }
    if (request.method === "POST" && documentId && action === "download") {
      const object = await downloadStaffDocument(actor, env, staffId, documentId, requestId());
      return new Response(object.body, { headers: { "content-type": object.mimeType, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(object.displayFilename)}`, "cache-control": "private, no-store", etag: object.etag, ...corsHeaders(request, env) } });
    }
    if (request.method === "POST" && documentId && action === "withdraw") {
      const reason = (await body(request) as Record<string, unknown> | null)?.reason;
      await idempotentClinicCommand(actor, `clinic.staff_document.withdraw.${documentId}`, idempotencyKey(request), { staffId, documentId, reason }, async () => { await withdrawStaffDocument(actor, staffId, documentId, reason, requestId()); return { withdrawn: true }; });
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  } catch (cause) { return responseError(request, env, cause); }
}
