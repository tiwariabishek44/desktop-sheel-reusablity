import type { TenantBoundEnv } from "../../../shared/env";
import { ClinicCommandError, idempotencyKey, idempotentClinicCommand } from "../../../shared/clinicCommands";
import { corsHeaders, fail, json } from "../../../shared/http";
import { ClinicAuthorizationError, resolveClinicActor } from "../../auth/clinicAuth.service";
import { createPatientMediaReplacementIntent, createPatientMediaUploadIntent, finalisePatientMedia, listPatientMedia, parsePatientMediaReplacement, parsePatientMediaUploadIntent, PatientMediaError, uploadPatientMediaContent, viewPatientMedia, withdrawPatientMedia } from "./patientMedia.service";
import { drainPatientCaseMediaCleanupJobs } from "../internal/patientCaseMaintenance.service";

const mediaId = "[0-9a-f-]{36}";
const mediaActionPattern = new RegExp(`^/v1/patient-media/(${mediaId})/(finalise|view|withdraw|replace)$`, "i");
const mediaContentPattern = new RegExp(`^/v1/patient-media/(${mediaId})/content$`, "i");
const patientMediaPattern = new RegExp(`^/v1/patients/(${mediaId})/media$`, "i");
const body = async (request: Request): Promise<unknown> => request.json().catch(() => null);

function responseError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof ClinicCommandError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof PatientMediaError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "patient_media_unavailable", "X-ray imaging is temporarily unavailable. Please try again later.");
}

export async function patientMediaRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  const url = new URL(request.url);
  const actionMatch = url.pathname.match(mediaActionPattern);
  const contentMatch = url.pathname.match(mediaContentPattern);
  const listMatch = url.pathname.match(patientMediaPattern);
  try {
    const actor = await resolveClinicActor(request, env);
    if (request.method === "GET" && listMatch) {
      const chiefComplaintId = url.searchParams.get("chiefComplaintId");
      const media = await listPatientMedia(actor, listMatch[1], chiefComplaintId || null);
      await drainPatientCaseMediaCleanupJobs(actor, env, listMatch[1]);
      return json({ media }, request, env);
    }
    if (request.method === "POST" && url.pathname === "/v1/patient-media/upload-intents") {
      const input = parsePatientMediaUploadIntent(await body(request));
      const uploadIntent = await idempotentClinicCommand(actor, `clinic.patient_media.intent.${input.patientId}`, idempotencyKey(request), input, () => createPatientMediaUploadIntent(actor, env, input, crypto.randomUUID(), null, url.origin));
      return json({ uploadIntent }, request, env, 201);
    }
    if (request.method === "PUT" && contentMatch) {
      await uploadPatientMediaContent(actor, env, contentMatch[1], request, crypto.randomUUID());
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (request.method === "POST" && actionMatch?.[2] === "finalise") {
      const media = await idempotentClinicCommand(actor, `clinic.patient_media.finalise.${actionMatch[1]}`, idempotencyKey(request), { mediaAssetId: actionMatch[1] }, () => finalisePatientMedia(actor, env, actionMatch[1], crypto.randomUUID()));
      return json({ media }, request, env);
    }
    if (request.method === "POST" && actionMatch?.[2] === "replace") {
      const input = parsePatientMediaReplacement(await body(request));
      const uploadIntent = await idempotentClinicCommand(actor, `clinic.patient_media.replace.${actionMatch[1]}`, idempotencyKey(request), { mediaAssetId: actionMatch[1], ...input }, () => createPatientMediaReplacementIntent(actor, env, actionMatch[1], input, crypto.randomUUID(), url.origin));
      return json({ uploadIntent }, request, env, 201);
    }
    if (request.method === "POST" && actionMatch?.[2] === "view") {
      const object = await viewPatientMedia(actor, env, actionMatch[1], crypto.randomUUID());
      return new Response(object.body, { headers: { "content-type": object.mimeType, "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(object.displayFilename)}`, "cache-control": "private, no-store", etag: object.etag, ...corsHeaders(request, env) } });
    }
    if (request.method === "POST" && actionMatch?.[2] === "withdraw") {
      const reason = (await body(request) as Record<string, unknown> | null)?.reason;
      await idempotentClinicCommand(actor, `clinic.patient_media.withdraw.${actionMatch[1]}`, idempotencyKey(request), { mediaAssetId: actionMatch[1], reason }, async () => { await withdrawPatientMedia(actor, actionMatch[1], reason, crypto.randomUUID()); return { withdrawn: true }; });
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  } catch (cause) { return responseError(request, env, cause); }
}
