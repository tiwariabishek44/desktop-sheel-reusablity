import type { Env } from "../../shared/env";
import { fail, json } from "../../shared/http";
import type { PlatformActor } from "../auth/platformAuth";
import { TenantRow, TrialRow, TrialEventRow, LeadStatus, LeadRow, BillingStatus, BillingRow, DomainStatus, DomainRow, HistoryRow, schemaVersion, clinicLoginEmailPattern, tenantIdPattern, nepalDistrictKeys, now, recordOperationLog, hash, hashBytes, body, text, dateOnly, today, dateAfter, amount, oneOf, optionalText, normalisedDomain, base64Bytes, dispatchProvisioner, tenantDetail, idempotentReplay } from "../platformSupport";

export async function readTenantLogo(request: Request, env: Env, tenantId: string): Promise<Response> {
  const asset = await env.CONTROL_DB.prepare("SELECT logo_object_key, mime_type, byte_size FROM tenant_provisioning_assets WHERE tenant_id = ? AND status IN ('uploaded', 'seeded')").bind(tenantId).first<{ logo_object_key: string; mime_type: string; byte_size: number }>();
  if (!asset || !asset.logo_object_key.startsWith(`tenants/${tenantId}/branding/logo/`) || !['image/png', 'image/jpeg', 'image/webp'].includes(asset.mime_type) || asset.byte_size < 1 || asset.byte_size > 2_000_000) return fail(request, env, 404, 'logo_unavailable', 'The tenant logo is unavailable.');
  const object = await env.PRIVATE_BUCKET.get(asset.logo_object_key);
  if (!object || object.size !== asset.byte_size || (object.customMetadata?.tenantId && object.customMetadata.tenantId !== tenantId)) return fail(request, env, 404, 'logo_unavailable', 'The tenant logo is unavailable.');
  const bytes = new Uint8Array(await object.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...Array.from(bytes.subarray(offset, offset + 0x8000)));
  return json({ mimeType: asset.mime_type, base64: btoa(binary) }, request, env);
}

export async function uploadTenantLogo(request: Request, env: Env, actor: PlatformActor, tenantId: string): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key");
  if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "Logo data and an Idempotency-Key are required.");
  const displayFilename = text(input, "displayFilename", 180); const mimeType = text(input, "mimeType", 100); const base64 = text(input, "base64", 3_000_000);
  const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
  if (!displayFilename || !mimeType || !base64 || !allowedMimeTypes.has(mimeType)) return fail(request, env, 422, "invalid_logo", "Upload a PNG, JPEG, or WebP logo.");
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)); } catch { return fail(request, env, 422, "invalid_logo", "The logo data is not valid base64."); }
  if (bytes.byteLength === 0 || bytes.byteLength > 2_000_000) return fail(request, env, 422, "invalid_logo", "The logo must be no larger than 2 MB.");
  const checksum = await hashBytes(bytes); const requestHash = await hash({ tenantId, displayFilename, mimeType, checksum });
  const replay = await idempotentReplay(env, actor.firebaseUid, "platform.tenant.logo.upload", key, requestHash);
  if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different logo data.");
  if (replay) return json(replay.response, request, env, replay.status);
  const tenant = await env.CONTROL_DB.prepare("SELECT status FROM tenants WHERE tenant_id = ?").bind(tenantId).first<{ status: string }>();
  if (!tenant) return fail(request, env, 404, "tenant_not_found", "Tenant not found.");
  if (tenant.status !== "draft") return fail(request, env, 409, "invalid_tenant_state", "Upload the logo before controlled provisioning is queued.");
  if (await env.CONTROL_DB.prepare("SELECT tenant_id FROM tenant_provisioning_assets WHERE tenant_id = ?").bind(tenantId).first()) return fail(request, env, 409, "logo_already_uploaded", "A tenant logo is already awaiting provisioning.");
  const timestamp = now(); const objectKey = `tenants/${tenantId}/branding/logo/${crypto.randomUUID()}/original`;
  await env.PRIVATE_BUCKET.put(objectKey, bytes, { httpMetadata: { contentType: mimeType }, customMetadata: { checksum, tenantId, assetKind: "clinic_logo" } });
  const responseBody = { logo: { displayFilename, mimeType, byteSize: bytes.byteLength, status: "uploaded" } };
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("INSERT INTO tenant_provisioning_assets (tenant_id, logo_object_key, display_filename, mime_type, byte_size, checksum, status, uploaded_at, uploaded_by_platform_administrator_uid) VALUES (?, ?, ?, ?, ?, ?, 'uploaded', ?, ?)").bind(tenantId, objectKey, displayFilename, mimeType, bytes.byteLength, checksum, timestamp, actor.firebaseUid),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_logo_uploaded', ?, ?, ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ mimeType, byteSize: bytes.byteLength }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.tenant.logo.upload', ?, ?, ?, 201, ?)").bind(actor.firebaseUid, key, requestHash, JSON.stringify(responseBody), timestamp),
  ]);
  return json(responseBody, request, env, 201);
}

export async function queueProvisioning(request: Request, env: Env, actor: PlatformActor, tenantId: string): Promise<Response> {
  const key = request.headers.get("idempotency-key"); if (!key || key.length > 128) return fail(request, env, 422, "invalid_request", "An Idempotency-Key is required.");
  const requestHash = await hash({ tenantId, action: "provision" }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.tenant.provision", key, requestHash);
  if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with a different request.");
  if (replay) return json(replay.response, request, env, replay.status);
  // A prior request may have queued the durable operation successfully but lost
  // power/network before its replay record was written. The operation itself is
  // also idempotent evidence, so recover that narrow case instead of creating a
  // second provisioning command or reporting a misleading state conflict.
  const priorOperation = await env.CONTROL_DB.prepare("SELECT request_fingerprint FROM platform_operations WHERE tenant_id = ? AND actor_uid = ? AND operation_type = 'provision_tenant' AND idempotency_key = ?").bind(tenantId, actor.firebaseUid, key).first<{ request_fingerprint: string }>();
  if (priorOperation) {
    if (priorOperation.request_fingerprint !== requestHash) return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with a different request.");
    const priorDetail = await tenantDetail(env, tenantId);
    return priorDetail ? json(priorDetail, request, env, 202) : fail(request, env, 500, "tenant_incomplete", "The queued tenant could not be read.");
  }
  const tenant = await env.CONTROL_DB.prepare("SELECT status FROM tenants WHERE tenant_id = ?").bind(tenantId).first<{ status: string }>();
  if (!tenant) return fail(request, env, 404, "tenant_not_found", "Tenant not found."); if (tenant.status !== "draft") return fail(request, env, 409, "invalid_tenant_state", "Only a draft tenant can be queued for provisioning.");
  if (!await env.CONTROL_DB.prepare("SELECT tenant_id FROM tenant_provisioning_assets WHERE tenant_id = ? AND status = 'uploaded'").bind(tenantId).first()) return fail(request, env, 422, "clinic_logo_required", "Upload the clinic logo before controlled provisioning is queued.");
  const timestamp = now(); const operationId = crypto.randomUUID();
  const steps = [
    ["create_clinic_d1", 1], ["apply_clinic_schema", 2], ["deploy_worker_binding", 3],
    ["initialize_r2_prefix", 4], ["bootstrap_firebase_admin", 5], ["verify_readiness", 6],
  ] as const;
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("UPDATE tenants SET status = 'provisioning', updated_at = ? WHERE tenant_id = ?").bind(timestamp, tenantId),
    env.CONTROL_DB.prepare("UPDATE tenant_databases SET state = 'creating', updated_at = ? WHERE tenant_id = ?").bind(timestamp, tenantId),
    env.CONTROL_DB.prepare("INSERT INTO platform_operations (operation_id, tenant_id, operation_type, status, actor_uid, idempotency_key, request_fingerprint, created_at, updated_at) VALUES (?, ?, 'provision_tenant', 'queued', ?, ?, ?, ?, ?)").bind(operationId, tenantId, actor.firebaseUid, key, requestHash, timestamp, timestamp),
    ...steps.map(([stepKey, stepOrder]) => env.CONTROL_DB.prepare("INSERT INTO platform_operation_steps (operation_step_id, operation_id, step_key, step_order, status, safe_detail, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', '{}', ?, ?)").bind(crypto.randomUUID(), operationId, stepKey, stepOrder, timestamp, timestamp)),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_provisioning_queued', ?, '{}', ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), timestamp),
  ]);
  try {
    const dispatch = await dispatchProvisioner(env, tenantId);
    if (dispatch === "local_queue_only") {
      await recordOperationLog(env, {
        operationId,
        tenantId,
        level: "warning",
        eventCode: "local_provisioner_not_started",
        message:
          "Tenant data and logo were created locally. Clinic provisioning is waiting because local mode does not dispatch the restricted staging provisioner.",
        safeMetadata: { environment: env.APP_ENV },
      });
    } else {
      await recordOperationLog(env, {
        operationId,
        tenantId,
        level: "info",
        eventCode: "provisioner_dispatched",
        message:
          "The restricted staging provisioner accepted this tenant job and will report each verified step here.",
      });
    }
  } catch (cause) {
    const errorCode = cause instanceof Error ? cause.message.slice(0, 120) : "provisioner_dispatch_failed";
    const failedAt = now();
    await env.CONTROL_DB.batch([
      env.CONTROL_DB.prepare("UPDATE tenants SET status = 'failed', updated_at = ? WHERE tenant_id = ?").bind(failedAt, tenantId),
      env.CONTROL_DB.prepare("UPDATE tenant_databases SET state = 'failed', updated_at = ? WHERE tenant_id = ?").bind(failedAt, tenantId),
      env.CONTROL_DB.prepare("UPDATE platform_operations SET status = 'failed', error_code = ?, updated_at = ? WHERE operation_id = ?").bind(errorCode, failedAt, operationId),
      env.CONTROL_DB.prepare("UPDATE platform_operation_steps SET status = 'failed', error_code = ?, updated_at = ? WHERE operation_id = ? AND step_key = 'create_clinic_d1'").bind(errorCode, failedAt, operationId),
      env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_provisioning_dispatch_failed', ?, ?, ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ errorCode }), failedAt),
    ]);
    await recordOperationLog(env, {
      operationId,
      tenantId,
      level: "error",
      eventCode: "provisioner_dispatch_failed",
      message: "The restricted provisioner could not be started.",
      safeMetadata: { errorCode },
    });
    const failedDetail = await tenantDetail(env, tenantId);
    return failedDetail ? json(failedDetail, request, env, 503) : fail(request, env, 500, "tenant_incomplete", "The tenant could not be read after provisioning dispatch failed.");
  }
  const detail = await tenantDetail(env, tenantId); if (!detail) return fail(request, env, 500, "tenant_incomplete", "The tenant could not be read after queueing.");
  await env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.tenant.provision', ?, ?, ?, 202, ?)").bind(actor.firebaseUid, key, requestHash, JSON.stringify(detail), timestamp).run();
  return json(detail, request, env, 202);
}
