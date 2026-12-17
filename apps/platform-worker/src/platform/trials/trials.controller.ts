import type { Env } from "../../shared/env";
import { fail, json } from "../../shared/http";
import type { PlatformActor } from "../auth/platformAuth";
import { TenantRow, TrialRow, TrialEventRow, LeadStatus, LeadRow, BillingStatus, BillingRow, DomainStatus, DomainRow, HistoryRow, schemaVersion, clinicLoginEmailPattern, tenantIdPattern, nepalDistrictKeys, now, recordOperationLog, hash, hashBytes, body, text, dateOnly, today, dateAfter, amount, oneOf, optionalText, normalisedDomain, base64Bytes, dispatchProvisioner, tenantDetail, idempotentReplay } from "../platformSupport";

export async function expireActiveTrials(env: Env): Promise<void> {
  const timestamp = now();
  await env.CONTROL_DB.prepare(
    "UPDATE tenant_trials SET status = 'expired', updated_at = ? WHERE status = 'active' AND ends_on < ?",
  ).bind(timestamp, today()).run();
}

export function trialView(trial: TrialRow, events: TrialEventRow[]) {
  return {
    trialId: trial.trial_id,
    tenantId: trial.tenant_id,
    clinicName: trial.clinic_name,
    startsOn: trial.starts_on,
    endsOn: trial.ends_on,
    status: trial.status,
    convertedAt: trial.converted_at,
    createdAt: trial.created_at,
    updatedAt: trial.updated_at,
    events: events.map((event) => ({
      eventId: event.trial_event_id,
      action: event.action,
      priorStatus: event.prior_status,
      nextStatus: event.next_status,
      priorEndsOn: event.prior_ends_on,
      nextEndsOn: event.next_ends_on,
      reason: event.reason,
      actorUid: event.actor_uid,
      createdAt: event.created_at,
    })),
  };
}

export async function trialDetail(env: Env, trialId: string): Promise<Record<string, unknown> | null> {
  const trial = await env.CONTROL_DB.prepare(
    "SELECT tr.trial_id, tr.tenant_id, tr.starts_on, tr.ends_on, tr.status, tr.converted_at, tr.created_at, tr.updated_at, t.clinic_name FROM tenant_trials tr JOIN tenants t ON t.tenant_id = tr.tenant_id WHERE tr.trial_id = ?",
  ).bind(trialId).first<TrialRow>();
  if (!trial) return null;
  const events = await env.CONTROL_DB.prepare(
    "SELECT trial_event_id, action, prior_status, next_status, prior_ends_on, next_ends_on, reason, actor_uid, created_at FROM tenant_trial_events WHERE trial_id = ? ORDER BY created_at DESC",
  ).bind(trialId).all<TrialEventRow>();
  return { trial: trialView(trial, events.results) };
}

export async function listTrials(request: Request, env: Env): Promise<Response> {
  await expireActiveTrials(env);
  const tenantId = new URL(request.url).searchParams.get("tenantId");
  if (tenantId && !tenantIdPattern.test(tenantId)) return fail(request, env, 422, "invalid_tenant", "The tenant identifier is not valid.");
  const query = "SELECT tr.trial_id, tr.tenant_id, tr.starts_on, tr.ends_on, tr.status, tr.converted_at, tr.created_at, tr.updated_at, t.clinic_name FROM tenant_trials tr JOIN tenants t ON t.tenant_id = tr.tenant_id";
  const order = " ORDER BY CASE tr.status WHEN 'active' THEN 0 WHEN 'expired' THEN 1 ELSE 2 END, tr.ends_on ASC, tr.created_at DESC";
  const rows = tenantId
    ? await env.CONTROL_DB.prepare(`${query} WHERE tr.tenant_id = ?${order}`).bind(tenantId).all<TrialRow>()
    : await env.CONTROL_DB.prepare(`${query}${order}`).all<TrialRow>();
  const counts = { active: 0, endingSoon: 0, expired: 0, converted: 0, cancelled: 0 };
  const endingSoonAt = dateAfter(7);
  for (const trial of rows.results) {
    if (trial.status === "active") {
      counts.active += 1;
      if (trial.ends_on <= endingSoonAt) counts.endingSoon += 1;
    } else if (trial.status === "expired") counts.expired += 1;
    else if (trial.status === "converted") counts.converted += 1;
    else counts.cancelled += 1;
  }
  return json({ summary: counts, trials: rows.results.map((trial) => trialView(trial, [])) }, request, env);
}

export async function createTrial(request: Request, env: Env, actor: PlatformActor): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key");
  if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const tenantId = typeof input.tenantId === "string" && tenantIdPattern.test(input.tenantId) ? input.tenantId : null;
  const startsOn = dateOnly(input.startsOn); const endsOn = dateOnly(input.endsOn);
  const suppliedReason = input.reason === undefined ? null : text(input, "reason", 1_000);
  if (!tenantId || !startsOn || !endsOn || (input.reason !== undefined && !suppliedReason) || startsOn > endsOn || startsOn > today() || endsOn < today()) return fail(request, env, 422, "invalid_trial", "Use valid dates from today onward, with a start date no later than the end date.");
  const reason = suppliedReason ?? "Trial created.";
  const requestHash = await hash({ tenantId, startsOn, endsOn, reason }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.trial.create", key, requestHash);
  if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different trial details.");
  if (replay) return json(replay.response, request, env, replay.status);
  await expireActiveTrials(env);
  const tenant = await env.CONTROL_DB.prepare("SELECT status FROM tenants WHERE tenant_id = ?").bind(tenantId).first<{ status: string }>();
  if (!tenant) return fail(request, env, 404, "tenant_not_found", "Tenant not found.");
  if (tenant.status !== "active") return fail(request, env, 409, "invalid_tenant_state", "Trials can be created only for an active tenant.");
  if (await env.CONTROL_DB.prepare("SELECT trial_id FROM tenant_trials WHERE tenant_id = ? AND status = 'active'").bind(tenantId).first()) return fail(request, env, 409, "active_trial_exists", "This tenant already has an active trial.");
  const trialId = crypto.randomUUID(); const timestamp = now();
  const responseBody: Record<string, unknown> = { trial: { trialId, tenantId, startsOn, endsOn, status: "active", convertedAt: null, createdAt: timestamp, updatedAt: timestamp } };
  try {
    await env.CONTROL_DB.batch([
      env.CONTROL_DB.prepare("INSERT INTO tenant_trials (trial_id, tenant_id, starts_on, ends_on, status, converted_at, created_at, updated_at) VALUES (?, ?, ?, ?, 'active', NULL, ?, ?)").bind(trialId, tenantId, startsOn, endsOn, timestamp, timestamp),
      env.CONTROL_DB.prepare("INSERT INTO tenant_trial_events (trial_event_id, trial_id, tenant_id, action, prior_status, next_status, prior_ends_on, next_ends_on, reason, actor_uid, created_at) VALUES (?, ?, ?, 'created', NULL, 'active', NULL, ?, ?, ?, ?)").bind(crypto.randomUUID(), trialId, tenantId, endsOn, reason, actor.firebaseUid, timestamp),
      env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_trial_created', ?, ?, ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ trialId, startsOn, endsOn, reason }), timestamp),
      env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.trial.create', ?, ?, ?, 201, ?)").bind(actor.firebaseUid, key, requestHash, JSON.stringify(responseBody), timestamp),
    ]);
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes("UNIQUE constraint failed")) return fail(request, env, 409, "active_trial_exists", "This tenant already has an active trial.");
    throw cause;
  }
  return json(responseBody, request, env, 201);
}

export async function changeTrial(request: Request, env: Env, actor: PlatformActor, trialId: string, action: "extend" | "convert" | "cancel"): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key");
  if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const reason = text(input, "reason", 1_000); const endsOn = action === "extend" ? dateOnly(input.endsOn) : null;
  if (!reason || (action === "extend" && !endsOn)) return fail(request, env, 422, "invalid_trial", action === "extend" ? "Provide a valid new end date and a reason." : "Provide a reason for this controlled trial change.");
  const requestHash = await hash({ trialId, action, endsOn, reason }); const scope = `platform.trial.${action}`;
  const replay = await idempotentReplay(env, actor.firebaseUid, scope, key, requestHash);
  if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different trial details.");
  if (replay) return json(replay.response, request, env, replay.status);
  await expireActiveTrials(env);
  const trial = await env.CONTROL_DB.prepare("SELECT trial_id, tenant_id, starts_on, ends_on, status, converted_at, created_at, updated_at FROM tenant_trials WHERE trial_id = ?").bind(trialId).first<TrialRow>();
  if (!trial) return fail(request, env, 404, "trial_not_found", "Trial not found.");
  if (trial.status !== "active") return fail(request, env, 409, "invalid_trial_state", "Only an active trial can be changed.");
  if (action === "extend" && (!endsOn || endsOn <= trial.ends_on || endsOn < today())) return fail(request, env, 422, "invalid_trial", "The new end date must be after the current end date.");
  const timestamp = now(); const nextStatus: TrialRow["status"] = action === "extend" ? "active" : action === "convert" ? "converted" : "cancelled";
  const eventAction: TrialEventRow["action"] = action === "extend" ? "extended" : action === "convert" ? "converted" : "cancelled";
  const nextEndsOn = action === "extend" ? endsOn! : trial.ends_on;
  const responseBody: Record<string, unknown> = { trial: { trialId, tenantId: trial.tenant_id, startsOn: trial.starts_on, endsOn: nextEndsOn, status: nextStatus, convertedAt: action === "convert" ? timestamp : null, updatedAt: timestamp } };
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("UPDATE tenant_trials SET ends_on = ?, status = ?, converted_at = ?, updated_at = ? WHERE trial_id = ? AND status = 'active'").bind(nextEndsOn, nextStatus, action === "convert" ? timestamp : null, timestamp, trialId),
    env.CONTROL_DB.prepare("INSERT INTO tenant_trial_events (trial_event_id, trial_id, tenant_id, action, prior_status, next_status, prior_ends_on, next_ends_on, reason, actor_uid, created_at) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), trialId, trial.tenant_id, eventAction, nextStatus, trial.ends_on, nextEndsOn, reason, actor.firebaseUid, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), trial.tenant_id, actor.firebaseUid, `tenant_trial_${eventAction}`, crypto.randomUUID(), JSON.stringify({ trialId, priorEndsOn: trial.ends_on, nextEndsOn, reason }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 200, ?)").bind(actor.firebaseUid, scope, key, requestHash, JSON.stringify(responseBody), timestamp),
  ]);
  return json(responseBody, request, env);
}
