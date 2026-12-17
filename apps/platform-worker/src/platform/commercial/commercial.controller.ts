import type { Env } from "../../shared/env";
import { fail, json } from "../../shared/http";
import type { PlatformActor } from "../auth/platformAuth";
import { expireActiveTrials, trialView } from "../trials/trials.controller";
import { TenantRow, TrialRow, TrialEventRow, LeadStatus, LeadRow, BillingStatus, BillingRow, DomainStatus, DomainRow, HistoryRow, schemaVersion, clinicLoginEmailPattern, tenantIdPattern, nepalDistrictKeys, now, recordOperationLog, hash, hashBytes, body, text, dateOnly, today, dateAfter, amount, oneOf, optionalText, normalisedDomain, base64Bytes, dispatchProvisioner, tenantDetail, idempotentReplay } from "../platformSupport";

export function leadView(lead: LeadRow) {
  return { leadId: lead.lead_id, clinicName: lead.clinic_name, contactName: lead.contact_name, contactPhone: lead.contact_phone, contactEmail: lead.contact_email, source: lead.source, status: lead.status, nextFollowUpOn: lead.next_follow_up_on, notes: lead.notes, createdAt: lead.created_at, updatedAt: lead.updated_at };
}

export async function listLeads(request: Request, env: Env): Promise<Response> {
  const status = new URL(request.url).searchParams.get("status");
  if (status && !oneOf(status, ["new", "follow_up", "positive", "negative", "closed"] as const)) return fail(request, env, 422, "invalid_lead_status", "The lead status is not valid.");
  const rows = status
    ? await env.CONTROL_DB.prepare("SELECT lead_id, clinic_name, contact_name, contact_phone, contact_email, source, status, next_follow_up_on, notes, created_at, updated_at FROM sales_leads WHERE status = ? ORDER BY CASE WHEN next_follow_up_on IS NULL THEN 1 ELSE 0 END, next_follow_up_on ASC, updated_at DESC").bind(status).all<LeadRow>()
    : await env.CONTROL_DB.prepare("SELECT lead_id, clinic_name, contact_name, contact_phone, contact_email, source, status, next_follow_up_on, notes, created_at, updated_at FROM sales_leads ORDER BY CASE WHEN next_follow_up_on IS NULL THEN 1 ELSE 0 END, next_follow_up_on ASC, updated_at DESC").all<LeadRow>();
  const summary = { new: 0, followUpDue: 0, positive: 0, negativeOrClosed: 0 };
  for (const lead of rows.results) {
    if (lead.status === "new") summary.new += 1;
    if (lead.status === "follow_up" && lead.next_follow_up_on && lead.next_follow_up_on <= today()) summary.followUpDue += 1;
    if (lead.status === "positive") summary.positive += 1;
    if (lead.status === "negative" || lead.status === "closed") summary.negativeOrClosed += 1;
  }
  return json({ summary, leads: rows.results.map(leadView) }, request, env);
}

export async function createLead(request: Request, env: Env, actor: PlatformActor): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key");
  if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const clinicName = text(input, "clinicName", 140); const contactName = text(input, "contactName", 140); const source = text(input, "source", 80); const status = oneOf(input.status ?? "new", ["new", "follow_up", "positive", "negative", "closed"] as const); const nextFollowUpOn = input.nextFollowUpOn === null || input.nextFollowUpOn === undefined || input.nextFollowUpOn === "" ? null : dateOnly(input.nextFollowUpOn); const notes = optionalText(input, "notes", 4_000) ?? ""; const contactPhone = optionalText(input, "contactPhone", 48); const contactEmail = optionalText(input, "contactEmail", 254);
  if (!clinicName || !contactName || !source || !status || (input.nextFollowUpOn && !nextFollowUpOn) || (contactEmail && !contactEmail.includes("@"))) return fail(request, env, 422, "invalid_lead", "Provide the clinic, contact, source, valid status, and any follow-up date.");
  const fingerprint = await hash({ clinicName, contactName, source, status, nextFollowUpOn, notes, contactPhone, contactEmail }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.lead.create", key, fingerprint);
  if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different lead details.");
  if (replay) return json(replay.response, request, env, replay.status);
  const leadId = crypto.randomUUID(); const timestamp = now(); const responseBody: Record<string, unknown> = { lead: { leadId, clinicName, contactName, contactPhone, contactEmail, source, status, nextFollowUpOn, notes, createdAt: timestamp, updatedAt: timestamp } };
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("INSERT INTO sales_leads (lead_id, clinic_name, contact_name, contact_phone, contact_email, source, status, next_follow_up_on, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(leadId, clinicName, contactName, contactPhone, contactEmail, source, status, nextFollowUpOn, notes, timestamp, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, NULL, ?, 'sales_lead_created', ?, ?, ?)").bind(crypto.randomUUID(), actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ leadId, status, source }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.lead.create', ?, ?, ?, 201, ?)").bind(actor.firebaseUid, key, fingerprint, JSON.stringify(responseBody), timestamp),
  ]);
  return json(responseBody, request, env, 201);
}

export async function updateLead(request: Request, env: Env, actor: PlatformActor, leadId: string): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key");
  if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const current = await env.CONTROL_DB.prepare("SELECT lead_id, clinic_name, contact_name, contact_phone, contact_email, source, status, next_follow_up_on, notes, created_at, updated_at FROM sales_leads WHERE lead_id = ?").bind(leadId).first<LeadRow>();
  if (!current) return fail(request, env, 404, "lead_not_found", "Lead not found.");
  const clinicName = input.clinicName === undefined ? current.clinic_name : text(input, "clinicName", 140); const contactName = input.contactName === undefined ? current.contact_name : text(input, "contactName", 140); const source = input.source === undefined ? current.source : text(input, "source", 80); const status = input.status === undefined ? current.status : oneOf(input.status, ["new", "follow_up", "positive", "negative", "closed"] as const); const nextFollowUpOn = input.nextFollowUpOn === undefined ? current.next_follow_up_on : input.nextFollowUpOn === null || input.nextFollowUpOn === "" ? null : dateOnly(input.nextFollowUpOn); const notes = input.notes === undefined ? current.notes : optionalText(input, "notes", 4_000) ?? ""; const contactPhone = input.contactPhone === undefined ? current.contact_phone : optionalText(input, "contactPhone", 48); const contactEmail = input.contactEmail === undefined ? current.contact_email : optionalText(input, "contactEmail", 254);
  if (!clinicName || !contactName || !source || !status || nextFollowUpOn === undefined || (contactEmail && !contactEmail.includes("@"))) return fail(request, env, 422, "invalid_lead", "Provide valid lead details.");
  const fingerprint = await hash({ leadId, clinicName, contactName, source, status, nextFollowUpOn, notes, contactPhone, contactEmail }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.lead.update", key, fingerprint);
  if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different lead details.");
  if (replay) return json(replay.response, request, env, replay.status);
  const timestamp = now(); const responseBody: Record<string, unknown> = { lead: { leadId, clinicName, contactName, contactPhone, contactEmail, source, status, nextFollowUpOn, notes, createdAt: current.created_at, updatedAt: timestamp } };
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("UPDATE sales_leads SET clinic_name = ?, contact_name = ?, contact_phone = ?, contact_email = ?, source = ?, status = ?, next_follow_up_on = ?, notes = ?, updated_at = ? WHERE lead_id = ?").bind(clinicName, contactName, contactPhone, contactEmail, source, status, nextFollowUpOn, notes, timestamp, leadId),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, NULL, ?, 'sales_lead_updated', ?, ?, ?)").bind(crypto.randomUUID(), actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ leadId, previousStatus: current.status, nextStatus: status }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.lead.update', ?, ?, ?, 200, ?)").bind(actor.firebaseUid, key, fingerprint, JSON.stringify(responseBody), timestamp),
  ]);
  return json(responseBody, request, env);
}

export async function expireCommercialRecords(env: Env): Promise<void> {
  const timestamp = now(); const date = today();
  const [billing, domains] = await Promise.all([
    env.CONTROL_DB.prepare("SELECT subscription_id, tenant_id, package_code, amount, starts_on, next_renewal_on, status, created_at, updated_at FROM tenant_billing_subscriptions WHERE status IN ('active', 'due') AND next_renewal_on < ?").bind(date).all<BillingRow>(),
    env.CONTROL_DB.prepare("SELECT domain_id, tenant_id, domain_name, purchased_on, next_renewal_on, purchase_amount, renewal_amount, status, created_at, updated_at FROM tenant_domains WHERE status IN ('active', 'expiring') AND next_renewal_on < ?").bind(date).all<DomainRow>(),
  ]);
  const statements: D1PreparedStatement[] = [];
  for (const row of billing.results) {
    const prior = billingView(row); const next = { packageCode: row.package_code, amount: row.amount, startsOn: row.starts_on, nextRenewalOn: row.next_renewal_on, status: "expired" };
    statements.push(
      env.CONTROL_DB.prepare("UPDATE tenant_billing_subscriptions SET status = 'expired', updated_at = ? WHERE subscription_id = ?").bind(timestamp, row.subscription_id),
      env.CONTROL_DB.prepare("INSERT INTO tenant_billing_history (billing_history_id, subscription_id, tenant_id, event_type, effective_on, previous_state, next_state, note, actor_uid, created_at) VALUES (?, ?, ?, 'expired', ?, ?, ?, ?, 'system', ?)").bind(crypto.randomUUID(), row.subscription_id, row.tenant_id, date, JSON.stringify(prior), JSON.stringify(next), "Renewal date passed; status set automatically.", timestamp),
      env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, 'system', 'tenant_billing_expired', ?, ?, ?)").bind(crypto.randomUUID(), row.tenant_id, crypto.randomUUID(), JSON.stringify({ subscriptionId: row.subscription_id }), timestamp),
    );
  }
  for (const row of domains.results) {
    const prior = domainView(row); const next = { domainName: row.domain_name, purchasedOn: row.purchased_on, nextRenewalOn: row.next_renewal_on, purchaseAmount: row.purchase_amount, renewalAmount: row.renewal_amount, status: "expired" };
    statements.push(
      env.CONTROL_DB.prepare("UPDATE tenant_domains SET status = 'expired', updated_at = ? WHERE domain_id = ?").bind(timestamp, row.domain_id),
      env.CONTROL_DB.prepare("INSERT INTO tenant_domain_history (domain_history_id, domain_id, tenant_id, event_type, effective_on, previous_state, next_state, note, actor_uid, created_at) VALUES (?, ?, ?, 'expired', ?, ?, ?, ?, 'system', ?)").bind(crypto.randomUUID(), row.domain_id, row.tenant_id, date, JSON.stringify(prior), JSON.stringify(next), "Renewal date passed; status set automatically.", timestamp),
      env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, 'system', 'tenant_domain_expired', ?, ?, ?)").bind(crypto.randomUUID(), row.tenant_id, crypto.randomUUID(), JSON.stringify({ domainId: row.domain_id }), timestamp),
    );
  }
  if (statements.length) await env.CONTROL_DB.batch(statements);
}

export function billingView(row: BillingRow) { return { subscriptionId: row.subscription_id, tenantId: row.tenant_id, clinicName: row.clinic_name, packageCode: row.package_code, amount: row.amount, startsOn: row.starts_on, nextRenewalOn: row.next_renewal_on, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at }; }

export function domainView(row: DomainRow) { return { domainId: row.domain_id, tenantId: row.tenant_id, clinicName: row.clinic_name, domainName: row.domain_name, purchasedOn: row.purchased_on, nextRenewalOn: row.next_renewal_on, purchaseAmount: row.purchase_amount, renewalAmount: row.renewal_amount, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at }; }

export function historyView(row: HistoryRow) { return { eventType: row.event_type, effectiveOn: row.effective_on, previousState: row.previous_state ? JSON.parse(row.previous_state) : null, nextState: JSON.parse(row.next_state), note: row.note, actorUid: row.actor_uid, createdAt: row.created_at }; }

export async function requireActiveTenant(env: Env, tenantId: string): Promise<"not_found" | "not_active" | null> { const tenant = await env.CONTROL_DB.prepare("SELECT status FROM tenants WHERE tenant_id = ?").bind(tenantId).first<{ status: string }>(); return !tenant ? "not_found" : tenant.status !== "active" ? "not_active" : null; }

export async function listBilling(request: Request, env: Env): Promise<Response> {
  await expireCommercialRecords(env); const tenantId = new URL(request.url).searchParams.get("tenantId");
  if (tenantId && !tenantIdPattern.test(tenantId)) return fail(request, env, 422, "invalid_tenant", "The tenant identifier is not valid.");
  const query = "SELECT s.subscription_id, s.tenant_id, s.package_code, s.amount, s.starts_on, s.next_renewal_on, s.status, s.created_at, s.updated_at, t.clinic_name FROM tenant_billing_subscriptions s JOIN tenants t ON t.tenant_id = s.tenant_id";
  const rows = tenantId ? await env.CONTROL_DB.prepare(`${query} WHERE s.tenant_id = ? ORDER BY s.updated_at DESC`).bind(tenantId).all<BillingRow>() : await env.CONTROL_DB.prepare(`${query} ORDER BY CASE s.status WHEN 'active' THEN 0 WHEN 'due' THEN 1 WHEN 'expired' THEN 2 ELSE 3 END, s.next_renewal_on ASC`).all<BillingRow>();
  const summary = { active: 0, dueSoon: 0, expiredOrDue: 0 };
  const soon = dateAfter(7); for (const row of rows.results) { if (row.status === "active") summary.active += 1; if (["active", "due"].includes(row.status) && row.next_renewal_on <= soon) summary.dueSoon += 1; if (["expired", "due"].includes(row.status)) summary.expiredOrDue += 1; }
  return json({ summary, subscriptions: rows.results.map(billingView) }, request, env);
}

export async function billingDetail(env: Env, subscriptionId: string): Promise<Record<string, unknown> | null> {
  const subscription = await env.CONTROL_DB.prepare("SELECT s.subscription_id, s.tenant_id, s.package_code, s.amount, s.starts_on, s.next_renewal_on, s.status, s.created_at, s.updated_at, t.clinic_name FROM tenant_billing_subscriptions s JOIN tenants t ON t.tenant_id = s.tenant_id WHERE s.subscription_id = ?").bind(subscriptionId).first<BillingRow>();
  if (!subscription) return null;
  const history = await env.CONTROL_DB.prepare("SELECT event_type, effective_on, previous_state, next_state, note, actor_uid, created_at FROM tenant_billing_history WHERE subscription_id = ? ORDER BY created_at DESC").bind(subscriptionId).all<HistoryRow>();
  return { subscription: billingView(subscription), history: history.results.map(historyView) };
}

export async function createBilling(request: Request, env: Env, actor: PlatformActor): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key"); if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const tenantId = typeof input.tenantId === "string" && tenantIdPattern.test(input.tenantId) ? input.tenantId : null; const packageCode = oneOf(input.packageCode, ["saas", "saas_website", "website"] as const); const subscriptionAmount = amount(input.amount); const startsOn = dateOnly(input.startsOn); const nextRenewalOn = dateOnly(input.nextRenewalOn); const note = optionalText(input, "note", 1_000) ?? "Subscription created.";
  if (!tenantId || !packageCode || subscriptionAmount === null || !startsOn || !nextRenewalOn || nextRenewalOn < startsOn) return fail(request, env, 422, "invalid_billing", "Provide an active tenant, package, integer rupee amount, and valid renewal dates.");
  const tenantError = await requireActiveTenant(env, tenantId); if (tenantError) return fail(request, env, tenantError === "not_found" ? 404 : 409, tenantError === "not_found" ? "tenant_not_found" : "invalid_tenant_state", tenantError === "not_found" ? "Tenant not found." : "Billing can be added only for an active tenant.");
  const fingerprint = await hash({ tenantId, packageCode, subscriptionAmount, startsOn, nextRenewalOn, note }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.billing.create", key, fingerprint); if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different billing details."); if (replay) return json(replay.response, request, env, replay.status);
  const subscriptionId = crypto.randomUUID(); const timestamp = now(); const state = { packageCode, amount: subscriptionAmount, startsOn, nextRenewalOn, status: "active" }; const responseBody: Record<string, unknown> = { subscription: { subscriptionId, tenantId, ...state, createdAt: timestamp, updatedAt: timestamp } };
  try { await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("INSERT INTO tenant_billing_subscriptions (subscription_id, tenant_id, package_code, amount, starts_on, next_renewal_on, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)").bind(subscriptionId, tenantId, packageCode, subscriptionAmount, startsOn, nextRenewalOn, timestamp, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO tenant_billing_history (billing_history_id, subscription_id, tenant_id, event_type, effective_on, previous_state, next_state, note, actor_uid, created_at) VALUES (?, ?, ?, 'created', ?, NULL, ?, ?, ?, ?)").bind(crypto.randomUUID(), subscriptionId, tenantId, startsOn, JSON.stringify(state), note, actor.firebaseUid, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_billing_created', ?, ?, ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ subscriptionId, packageCode, amount: subscriptionAmount }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.billing.create', ?, ?, ?, 201, ?)").bind(actor.firebaseUid, key, fingerprint, JSON.stringify(responseBody), timestamp),
  ]); } catch (cause) { if (cause instanceof Error && cause.message.includes("UNIQUE constraint failed")) return fail(request, env, 409, "current_subscription_exists", "This tenant already has a current subscription. Update it instead."); throw cause; }
  return json(responseBody, request, env, 201);
}

export async function updateBilling(request: Request, env: Env, actor: PlatformActor, subscriptionId: string): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key"); if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const current = await env.CONTROL_DB.prepare("SELECT subscription_id, tenant_id, package_code, amount, starts_on, next_renewal_on, status, created_at, updated_at FROM tenant_billing_subscriptions WHERE subscription_id = ?").bind(subscriptionId).first<BillingRow>(); if (!current) return fail(request, env, 404, "subscription_not_found", "Subscription not found.");
  const packageCode = input.packageCode === undefined ? current.package_code : oneOf(input.packageCode, ["saas", "saas_website", "website"] as const); const subscriptionAmount = input.amount === undefined ? current.amount : amount(input.amount); const startsOn = input.startsOn === undefined ? current.starts_on : dateOnly(input.startsOn); const nextRenewalOn = input.nextRenewalOn === undefined ? current.next_renewal_on : dateOnly(input.nextRenewalOn); const status = input.status === undefined ? current.status : oneOf(input.status, ["active", "due", "expired", "cancelled"] as const); const effectiveOn = input.effectiveOn === undefined ? today() : dateOnly(input.effectiveOn); const note = text(input, "note", 1_000);
  if (!packageCode || subscriptionAmount === null || !startsOn || !nextRenewalOn || nextRenewalOn < startsOn || !status || !effectiveOn || !note) return fail(request, env, 422, "invalid_billing", "Provide valid billing changes and an operator note.");
  const fingerprint = await hash({ subscriptionId, packageCode, subscriptionAmount, startsOn, nextRenewalOn, status, effectiveOn, note }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.billing.update", key, fingerprint); if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different billing details."); if (replay) return json(replay.response, request, env, replay.status);
  const timestamp = now(); const prior = billingView(current); const state = { packageCode, amount: subscriptionAmount, startsOn, nextRenewalOn, status }; const eventType = status === "cancelled" ? "cancelled" : current.status !== status ? "status_changed" : "updated"; const responseBody: Record<string, unknown> = { subscription: { subscriptionId, tenantId: current.tenant_id, ...state, createdAt: current.created_at, updatedAt: timestamp } };
  await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("UPDATE tenant_billing_subscriptions SET package_code = ?, amount = ?, starts_on = ?, next_renewal_on = ?, status = ?, updated_at = ? WHERE subscription_id = ?").bind(packageCode, subscriptionAmount, startsOn, nextRenewalOn, status, timestamp, subscriptionId),
    env.CONTROL_DB.prepare("INSERT INTO tenant_billing_history (billing_history_id, subscription_id, tenant_id, event_type, effective_on, previous_state, next_state, note, actor_uid, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), subscriptionId, current.tenant_id, eventType, effectiveOn, JSON.stringify(prior), JSON.stringify(state), note, actor.firebaseUid, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_billing_updated', ?, ?, ?)").bind(crypto.randomUUID(), current.tenant_id, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ subscriptionId, eventType, previousStatus: current.status, nextStatus: status }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.billing.update', ?, ?, ?, 200, ?)").bind(actor.firebaseUid, key, fingerprint, JSON.stringify(responseBody), timestamp),
  ]);
  return json(responseBody, request, env);
}

export async function listDomains(request: Request, env: Env): Promise<Response> {
  await expireCommercialRecords(env); const tenantId = new URL(request.url).searchParams.get("tenantId"); if (tenantId && !tenantIdPattern.test(tenantId)) return fail(request, env, 422, "invalid_tenant", "The tenant identifier is not valid.");
  const query = "SELECT d.domain_id, d.tenant_id, d.domain_name, d.purchased_on, d.next_renewal_on, d.purchase_amount, d.renewal_amount, d.status, d.created_at, d.updated_at, t.clinic_name FROM tenant_domains d JOIN tenants t ON t.tenant_id = d.tenant_id"; const rows = tenantId ? await env.CONTROL_DB.prepare(`${query} WHERE d.tenant_id = ? ORDER BY d.updated_at DESC`).bind(tenantId).all<DomainRow>() : await env.CONTROL_DB.prepare(`${query} ORDER BY CASE d.status WHEN 'active' THEN 0 WHEN 'expiring' THEN 1 WHEN 'expired' THEN 2 ELSE 3 END, d.next_renewal_on ASC`).all<DomainRow>();
  const summary = { active: 0, renewingSoon: 0, expired: 0 }; const soon = dateAfter(7); for (const row of rows.results) { if (row.status === "active") summary.active += 1; if (["active", "expiring"].includes(row.status) && row.next_renewal_on <= soon) summary.renewingSoon += 1; if (row.status === "expired") summary.expired += 1; }
  return json({ summary, domains: rows.results.map(domainView) }, request, env);
}

export async function domainDetail(env: Env, domainId: string): Promise<Record<string, unknown> | null> {
  const domain = await env.CONTROL_DB.prepare("SELECT d.domain_id, d.tenant_id, d.domain_name, d.purchased_on, d.next_renewal_on, d.purchase_amount, d.renewal_amount, d.status, d.created_at, d.updated_at, t.clinic_name FROM tenant_domains d JOIN tenants t ON t.tenant_id = d.tenant_id WHERE d.domain_id = ?").bind(domainId).first<DomainRow>(); if (!domain) return null;
  const history = await env.CONTROL_DB.prepare("SELECT event_type, effective_on, previous_state, next_state, note, actor_uid, created_at FROM tenant_domain_history WHERE domain_id = ? ORDER BY created_at DESC").bind(domainId).all<HistoryRow>(); return { domain: domainView(domain), history: history.results.map(historyView) };
}

export async function createDomain(request: Request, env: Env, actor: PlatformActor): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key"); if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const tenantId = typeof input.tenantId === "string" && tenantIdPattern.test(input.tenantId) ? input.tenantId : null; const domainName = normalisedDomain(input.domainName); const purchasedOn = dateOnly(input.purchasedOn); const nextRenewalOn = dateOnly(input.nextRenewalOn); const purchaseAmount = amount(input.purchaseAmount); const renewalAmount = amount(input.renewalAmount); const note = optionalText(input, "note", 1_000) ?? "Domain registered.";
  if (!tenantId || !domainName || !purchasedOn || !nextRenewalOn || nextRenewalOn < purchasedOn || purchaseAmount === null || renewalAmount === null) return fail(request, env, 422, "invalid_domain", "Provide an active tenant, normal domain name, valid dates, and integer rupee costs.");
  const tenantError = await requireActiveTenant(env, tenantId); if (tenantError) return fail(request, env, tenantError === "not_found" ? 404 : 409, tenantError === "not_found" ? "tenant_not_found" : "invalid_tenant_state", tenantError === "not_found" ? "Tenant not found." : "Domains can be added only for an active tenant.");
  const fingerprint = await hash({ tenantId, domainName, purchasedOn, nextRenewalOn, purchaseAmount, renewalAmount, note }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.domain.create", key, fingerprint); if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different domain details."); if (replay) return json(replay.response, request, env, replay.status);
  const domainId = crypto.randomUUID(); const timestamp = now(); const state = { domainName, purchasedOn, nextRenewalOn, purchaseAmount, renewalAmount, status: "active" }; const responseBody: Record<string, unknown> = { domain: { domainId, tenantId, ...state, createdAt: timestamp, updatedAt: timestamp } };
  try { await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("INSERT INTO tenant_domains (domain_id, tenant_id, domain_name, purchased_on, next_renewal_on, purchase_amount, renewal_amount, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)").bind(domainId, tenantId, domainName, purchasedOn, nextRenewalOn, purchaseAmount, renewalAmount, timestamp, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO tenant_domain_history (domain_history_id, domain_id, tenant_id, event_type, effective_on, previous_state, next_state, note, actor_uid, created_at) VALUES (?, ?, ?, 'registered', ?, NULL, ?, ?, ?, ?)").bind(crypto.randomUUID(), domainId, tenantId, purchasedOn, JSON.stringify(state), note, actor.firebaseUid, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_domain_created', ?, ?, ?)").bind(crypto.randomUUID(), tenantId, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ domainId, domainName }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.domain.create', ?, ?, ?, 201, ?)").bind(actor.firebaseUid, key, fingerprint, JSON.stringify(responseBody), timestamp),
  ]); } catch (cause) { if (cause instanceof Error && cause.message.includes("UNIQUE constraint failed")) return fail(request, env, 409, "domain_taken", "That domain name is already recorded for another tenant."); throw cause; }
  return json(responseBody, request, env, 201);
}

export async function updateDomain(request: Request, env: Env, actor: PlatformActor, domainId: string): Promise<Response> {
  const input = await body(request); const key = request.headers.get("idempotency-key"); if (!input || !key || key.length > 128) return fail(request, env, 422, "invalid_request", "A valid request body and Idempotency-Key are required.");
  const current = await env.CONTROL_DB.prepare("SELECT domain_id, tenant_id, domain_name, purchased_on, next_renewal_on, purchase_amount, renewal_amount, status, created_at, updated_at FROM tenant_domains WHERE domain_id = ?").bind(domainId).first<DomainRow>(); if (!current) return fail(request, env, 404, "domain_not_found", "Domain record not found.");
  const domainName = input.domainName === undefined ? current.domain_name : normalisedDomain(input.domainName); const purchasedOn = input.purchasedOn === undefined ? current.purchased_on : dateOnly(input.purchasedOn); const nextRenewalOn = input.nextRenewalOn === undefined ? current.next_renewal_on : dateOnly(input.nextRenewalOn); const purchaseAmount = input.purchaseAmount === undefined ? current.purchase_amount : amount(input.purchaseAmount); const renewalAmount = input.renewalAmount === undefined ? current.renewal_amount : amount(input.renewalAmount); const status = input.status === undefined ? current.status : oneOf(input.status, ["active", "expiring", "expired", "cancelled"] as const); const effectiveOn = input.effectiveOn === undefined ? today() : dateOnly(input.effectiveOn); const note = text(input, "note", 1_000);
  if (!domainName || !purchasedOn || !nextRenewalOn || nextRenewalOn < purchasedOn || purchaseAmount === null || renewalAmount === null || !status || !effectiveOn || !note) return fail(request, env, 422, "invalid_domain", "Provide valid domain changes and an operator note.");
  const fingerprint = await hash({ domainId, domainName, purchasedOn, nextRenewalOn, purchaseAmount, renewalAmount, status, effectiveOn, note }); const replay = await idempotentReplay(env, actor.firebaseUid, "platform.domain.update", key, fingerprint); if (replay === "conflict") return fail(request, env, 409, "idempotency_conflict", "This Idempotency-Key was already used with different domain details."); if (replay) return json(replay.response, request, env, replay.status);
  const timestamp = now(); const prior = domainView(current); const state = { domainName, purchasedOn, nextRenewalOn, purchaseAmount, renewalAmount, status }; const eventType = status === "cancelled" ? "cancelled" : current.status !== status ? "status_changed" : nextRenewalOn !== current.next_renewal_on ? "renewed" : "updated"; const responseBody: Record<string, unknown> = { domain: { domainId, tenantId: current.tenant_id, ...state, createdAt: current.created_at, updatedAt: timestamp } };
  try { await env.CONTROL_DB.batch([
    env.CONTROL_DB.prepare("UPDATE tenant_domains SET domain_name = ?, purchased_on = ?, next_renewal_on = ?, purchase_amount = ?, renewal_amount = ?, status = ?, updated_at = ? WHERE domain_id = ?").bind(domainName, purchasedOn, nextRenewalOn, purchaseAmount, renewalAmount, status, timestamp, domainId),
    env.CONTROL_DB.prepare("INSERT INTO tenant_domain_history (domain_history_id, domain_id, tenant_id, event_type, effective_on, previous_state, next_state, note, actor_uid, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), domainId, current.tenant_id, eventType, effectiveOn, JSON.stringify(prior), JSON.stringify(state), note, actor.firebaseUid, timestamp),
    env.CONTROL_DB.prepare("INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'tenant_domain_updated', ?, ?, ?)").bind(crypto.randomUUID(), current.tenant_id, actor.firebaseUid, crypto.randomUUID(), JSON.stringify({ domainId, eventType, previousStatus: current.status, nextStatus: status }), timestamp),
    env.CONTROL_DB.prepare("INSERT INTO idempotency_records (actor_uid, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, 'platform.domain.update', ?, ?, ?, 200, ?)").bind(actor.firebaseUid, key, fingerprint, JSON.stringify(responseBody), timestamp),
  ]); } catch (cause) { if (cause instanceof Error && cause.message.includes("UNIQUE constraint failed")) return fail(request, env, 409, "domain_taken", "That domain name is already recorded for another tenant."); throw cause; }
  return json(responseBody, request, env);
}

export async function platformDashboard(request: Request, env: Env): Promise<Response> {
  await expireActiveTrials(env); await expireCommercialRecords(env); const soon = dateAfter(7);
  const [tenants, trials, billing, domains, activity] = await Promise.all([
    env.CONTROL_DB.prepare("SELECT status, COUNT(*) AS count FROM tenants GROUP BY status").all<{ status: string; count: number }>(),
    env.CONTROL_DB.prepare("SELECT status, ends_on FROM tenant_trials").all<{ status: string; ends_on: string }>(),
    env.CONTROL_DB.prepare("SELECT status, next_renewal_on FROM tenant_billing_subscriptions").all<{ status: string; next_renewal_on: string }>(),
    env.CONTROL_DB.prepare("SELECT status, next_renewal_on FROM tenant_domains").all<{ status: string; next_renewal_on: string }>(),
    env.CONTROL_DB.prepare("SELECT a.action, a.created_at, t.clinic_name FROM platform_audit_events a LEFT JOIN tenants t ON t.tenant_id = a.tenant_id ORDER BY a.created_at DESC LIMIT 12").all<{ action: string; created_at: string; clinic_name: string | null }>(),
  ]);
  const tenantCounts = { total: 0, active: 0, provisioning: 0, failedOrSuspended: 0 }; for (const row of tenants.results) { tenantCounts.total += row.count; if (row.status === "active") tenantCounts.active += row.count; if (row.status === "provisioning") tenantCounts.provisioning += row.count; if (["failed", "recovery_required", "suspended"].includes(row.status)) tenantCounts.failedOrSuspended += row.count; }
  const trialCounts = { active: 0, endingSoon: 0, expired: 0, converted: 0 }; for (const row of trials.results) { if (row.status === "active") { trialCounts.active += 1; if (row.ends_on <= soon) trialCounts.endingSoon += 1; } else if (row.status === "expired") trialCounts.expired += 1; else if (row.status === "converted") trialCounts.converted += 1; }
  const billingCounts = { active: 0, dueSoon: 0, expiredOrDue: 0 }; for (const row of billing.results) { if (row.status === "active") billingCounts.active += 1; if (["active", "due"].includes(row.status) && row.next_renewal_on <= soon) billingCounts.dueSoon += 1; if (["expired", "due"].includes(row.status)) billingCounts.expiredOrDue += 1; }
  const domainCounts = { active: 0, renewingSoon: 0, expired: 0 }; for (const row of domains.results) { if (row.status === "active") domainCounts.active += 1; if (["active", "expiring"].includes(row.status) && row.next_renewal_on <= soon) domainCounts.renewingSoon += 1; if (row.status === "expired") domainCounts.expired += 1; }
  return json({ asOf: today(), tenants: tenantCounts, trials: trialCounts, billing: billingCounts, domains: domainCounts, activity: activity.results.map((row) => ({ action: row.action, createdAt: row.created_at, clinicName: row.clinic_name })) }, request, env);
}

export async function tenantCommercialSummary(request: Request, env: Env, tenantId: string): Promise<Response> {
  await expireActiveTrials(env); await expireCommercialRecords(env);
  const tenant = await env.CONTROL_DB.prepare("SELECT tenant_id FROM tenants WHERE tenant_id = ?").bind(tenantId).first(); if (!tenant) return fail(request, env, 404, "tenant_not_found", "Tenant not found.");
  const [trials, subscriptions, domains, activity] = await Promise.all([
    env.CONTROL_DB.prepare("SELECT trial_id, tenant_id, starts_on, ends_on, status, converted_at, created_at, updated_at FROM tenant_trials WHERE tenant_id = ? ORDER BY created_at DESC").bind(tenantId).all<TrialRow>(),
    env.CONTROL_DB.prepare("SELECT subscription_id, tenant_id, package_code, amount, starts_on, next_renewal_on, status, created_at, updated_at FROM tenant_billing_subscriptions WHERE tenant_id = ? ORDER BY created_at DESC").bind(tenantId).all<BillingRow>(),
    env.CONTROL_DB.prepare("SELECT domain_id, tenant_id, domain_name, purchased_on, next_renewal_on, purchase_amount, renewal_amount, status, created_at, updated_at FROM tenant_domains WHERE tenant_id = ? ORDER BY created_at DESC").bind(tenantId).all<DomainRow>(),
    env.CONTROL_DB.prepare("SELECT action, created_at FROM platform_audit_events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 12").bind(tenantId).all<{ action: string; created_at: string }>(),
  ]);
  const billingHistory = await Promise.all(subscriptions.results.map(async (row) => ({ subscriptionId: row.subscription_id, history: (await env.CONTROL_DB.prepare("SELECT event_type, effective_on, previous_state, next_state, note, actor_uid, created_at FROM tenant_billing_history WHERE subscription_id = ? ORDER BY created_at DESC").bind(row.subscription_id).all<HistoryRow>()).results.map(historyView) })));
  const domainHistory = await Promise.all(domains.results.map(async (row) => ({ domainId: row.domain_id, history: (await env.CONTROL_DB.prepare("SELECT event_type, effective_on, previous_state, next_state, note, actor_uid, created_at FROM tenant_domain_history WHERE domain_id = ? ORDER BY created_at DESC").bind(row.domain_id).all<HistoryRow>()).results.map(historyView) })));
  return json({ trials: trials.results.map((row) => trialView(row, [])), subscriptions: subscriptions.results.map(billingView), domains: domains.results.map(domainView), billingHistory, domainHistory, activity: activity.results.map((row) => ({ action: row.action, createdAt: row.created_at })) }, request, env);
}
