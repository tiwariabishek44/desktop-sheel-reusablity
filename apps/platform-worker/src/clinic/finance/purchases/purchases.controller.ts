import { resolveClinicActor, ClinicAuthorizationError } from "../../auth/clinicAuth.service";
import { requireClinicCapability } from "../../auth/clinicAccess";
import type { TenantBoundEnv } from "../../../shared/env";
import { fail, json } from "../../../shared/http";
import { correctPurchase, createPurchase, listPurchases, parsePurchaseCorrectionInput, parsePurchaseVoidInput, parsePurchaseWriteInput, PurchaseDomainError, voidPurchase } from "./purchases.service";

function purchaseError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof PurchaseDomainError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "purchase_unavailable", "The purchase invoice is temporarily unavailable. Please try again later.");
}

async function requestBody(request: Request): Promise<unknown> {
  try { return await request.json(); }
  catch { throw new PurchaseDomainError(422, "invalid_purchase_input", "A valid JSON purchase is required."); }
}

function command(request: Request) {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) throw new PurchaseDomainError(422, "invalid_purchase_input", "An Idempotency-Key is required.");
  return { idempotencyKey, requestId: crypto.randomUUID() };
}

export async function getPurchaseList(request: Request, env: TenantBoundEnv): Promise<Response> {
  try { const actor = await resolveClinicActor(request, env); requireClinicCapability(actor, "finance.manage"); return json({ purchases: await listPurchases(actor) }, request, env); }
  catch (cause) { return purchaseError(request, env, cause); }
}

export async function postPurchase(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ purchase: await createPurchase(actor, parsePurchaseWriteInput(await requestBody(request)), command(request)) }, request, env, 201);
  } catch (cause) { return purchaseError(request, env, cause); }
}

export async function postPurchaseVoid(request: Request, env: TenantBoundEnv, purchaseId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ purchase: await voidPurchase(actor, purchaseId, parsePurchaseVoidInput(await requestBody(request)), command(request)) }, request, env);
  } catch (cause) { return purchaseError(request, env, cause); }
}

export async function postPurchaseCorrection(request: Request, env: TenantBoundEnv, purchaseId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ purchase: await correctPurchase(actor, purchaseId, parsePurchaseCorrectionInput(await requestBody(request)), command(request)) }, request, env, 201);
  } catch (cause) { return purchaseError(request, env, cause); }
}
