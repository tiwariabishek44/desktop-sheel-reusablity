import type { TenantBoundEnv } from "../shared/env";
import { fail, json } from "../shared/http";
import { PlatformAuthorizationError, platformActor, type PlatformActor } from "./auth/platformAuth";
import { changeTrial, expireActiveTrials, listTrials, createTrial, trialDetail } from "./trials/trials.controller";
import { billingDetail, createBilling, createDomain, createLead, domainDetail, listBilling, listDomains, listLeads, platformDashboard, tenantCommercialSummary, updateBilling, updateDomain, updateLead } from "./commercial/commercial.controller";
import { createTenant, listTenants } from "./tenants/tenants.controller";
import { queueProvisioning, readTenantLogo, uploadTenantLogo } from "./provisioning/provisioning.controller";
import { tenantDetail } from "./platformSupport";
import { backupHealth } from "./backups/backupHealth.controller";
import { listDocuments, uploadDocument, readDocument } from "./tenants/tenantDocuments";

export async function platformRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith("/v1/platform/")) return fail(request, env, 404, "not_found", "Route not found.");
  let actor: PlatformActor;
  try {
    actor = await platformActor(request, env);
  } catch (cause) {
    if (cause instanceof PlatformAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
    return fail(request, env, 401, "platform_auth_required", "A verified platform administrator is required.");
  }
  if (request.method === "GET" && pathname === "/v1/platform/session") {
    return json({ session: { firebaseUid: actor.firebaseUid, displayName: actor.displayName, role: "platform_admin" } }, request, env);
  }
  if (request.method === "GET" && pathname === "/v1/platform/tenants") return listTenants(request, env);
  if (request.method === "POST" && pathname === "/v1/platform/tenants") return createTenant(request, env, actor);
  if (request.method === "GET" && pathname === "/v1/platform/trials") return listTrials(request, env);
  if (request.method === "POST" && pathname === "/v1/platform/trials") return createTrial(request, env, actor);
  if (request.method === "GET" && pathname === "/v1/platform/leads") return listLeads(request, env);
  if (request.method === "POST" && pathname === "/v1/platform/leads") return createLead(request, env, actor);
  const leadMatch = pathname.match(/^\/v1\/platform\/leads\/([0-9a-f-]{36})$/i);
  if (leadMatch) return request.method === "PATCH" ? updateLead(request, env, actor, leadMatch[1]) : fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  if (request.method === "GET" && pathname === "/v1/platform/billing") return listBilling(request, env);
  if (request.method === "POST" && pathname === "/v1/platform/billing") return createBilling(request, env, actor);
  const billingMatch = pathname.match(/^\/v1\/platform\/billing\/([0-9a-f-]{36})$/i);
  if (billingMatch) {
    if (request.method === "GET") { const detail = await billingDetail(env, billingMatch[1]); return detail ? json(detail, request, env) : fail(request, env, 404, "subscription_not_found", "Subscription not found."); }
    return request.method === "PATCH" ? updateBilling(request, env, actor, billingMatch[1]) : fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/platform/domains") return listDomains(request, env);
  if (request.method === "POST" && pathname === "/v1/platform/domains") return createDomain(request, env, actor);
  const domainMatch = pathname.match(/^\/v1\/platform\/domains\/([0-9a-f-]{36})$/i);
  if (domainMatch) {
    if (request.method === "GET") { const detail = await domainDetail(env, domainMatch[1]); return detail ? json(detail, request, env) : fail(request, env, 404, "domain_not_found", "Domain record not found."); }
    return request.method === "PATCH" ? updateDomain(request, env, actor, domainMatch[1]) : fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/platform/dashboard") return platformDashboard(request, env);
  if (request.method === "GET" && pathname === "/v1/platform/backup-health") return backupHealth(request, env);
  const trialMatch = pathname.match(/^\/v1\/platform\/trials\/([0-9a-f-]{36})(?:\/(extend|convert|cancel))?$/i);
  if (trialMatch) {
    const [, trialId, action] = trialMatch;
    if (request.method === "GET" && !action) {
      await expireActiveTrials(env);
      const detail = await trialDetail(env, trialId);
      return detail ? json(detail, request, env) : fail(request, env, 404, "trial_not_found", "Trial not found.");
    }
    if (request.method === "POST" && action && ["extend", "convert", "cancel"].includes(action)) return changeTrial(request, env, actor, trialId, action as "extend" | "convert" | "cancel");
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const documents = pathname.match(/^\/v1\/platform\/tenants\/([0-9a-f-]{36})\/documents(?:\/([0-9a-f-]{36}))?$/i);
  if (documents) {
    if (request.method === 'GET' && documents[2]) return readDocument(request, env, documents[1], documents[2]);
    if (request.method === 'GET' && !documents[2]) return listDocuments(request, env, documents[1]);
    if (request.method === 'POST' && !documents[2]) return uploadDocument(request, env, actor, documents[1]);
    return fail(request, env, 405, 'method_not_allowed', 'Method not allowed.');
  }
  const match = pathname.match(/^\/v1\/platform\/tenants\/([0-9a-f-]{36})(?:\/(provision|logo|commercial-summary))?$/i); if (!match) return fail(request, env, 404, "not_found", "Route not found.");
  const [, tenantId, action] = match;
  if (request.method === "GET" && !action) { const detail = await tenantDetail(env, tenantId); return detail ? json(detail, request, env) : fail(request, env, 404, "tenant_not_found", "Tenant not found."); }
  if (request.method === "GET" && action === "commercial-summary") return tenantCommercialSummary(request, env, tenantId);
  if (request.method === "GET" && action === "logo") return readTenantLogo(request, env, tenantId);
  if (request.method === "POST" && action === "logo") return uploadTenantLogo(request, env, actor, tenantId);
  if (request.method === "POST" && action === "provision") return queueProvisioning(request, env, actor, tenantId);
  return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
}
