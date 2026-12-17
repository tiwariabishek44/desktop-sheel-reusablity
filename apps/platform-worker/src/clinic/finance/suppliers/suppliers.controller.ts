import { resolveClinicActor } from "../../auth/clinicAuth.service";
import { ClinicAuthorizationError, hasClinicCapability, requireClinicCapability } from "../../auth/clinicAccess";
import type { TenantBoundEnv } from "../../../shared/env";
import { fail, json } from "../../../shared/http";
import { changeSupplier, createSupplier, labSupplierStatement, listLabSuppliers, listSuppliers, parseSupplierUpdateInput, parseSupplierWriteInput, readSupplierType, supplierStatement, SupplierDomainError } from "./suppliers.service";

function supplierError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof SupplierDomainError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "supplier_unavailable", "The supplier directory is temporarily unavailable. Please try again later.");
}

async function requestBody(request: Request): Promise<unknown> {
  try { return await request.json(); }
  catch { throw new SupplierDomainError(422, "invalid_supplier_input", "A valid JSON supplier is required."); }
}

function command(request: Request) {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) throw new SupplierDomainError(422, "invalid_supplier_input", "An Idempotency-Key is required.");
  return { idempotencyKey, requestId: crypto.randomUUID() };
}

export async function getSupplierList(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    const scope = new URL(request.url).searchParams.get("scope");
    requireClinicCapability(actor, scope === "lab" ? "lab_tracker.access" : "finance.manage");
    return json({ suppliers: scope === "lab" ? await listLabSuppliers(actor) : await listSuppliers(actor) }, request, env);
  }
  catch (cause) { return supplierError(request, env, cause); }
}

export async function getSupplierStatement(request: Request, env: TenantBoundEnv, supplierId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    const scope = new URL(request.url).searchParams.get("scope");
    requireClinicCapability(actor, scope === "lab" ? "lab_tracker.access" : "finance.manage");
    return json({ statement: scope === "lab" ? await labSupplierStatement(actor, supplierId) : await supplierStatement(actor, supplierId) }, request, env);
  }
  catch (cause) { return supplierError(request, env, cause); }
}

export async function postSupplier(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    const input = parseSupplierWriteInput(await requestBody(request));
    requireClinicCapability(actor, input.supplierType === "lab" ? "lab_tracker.access" : "finance.manage");
    return json({ supplier: await createSupplier(actor, input, command(request)) }, request, env, 201);
  } catch (cause) { return supplierError(request, env, cause); }
}

export async function patchSupplier(request: Request, env: TenantBoundEnv, supplierId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    const input = parseSupplierUpdateInput(await requestBody(request));
    if (!hasClinicCapability(actor, "finance.manage")) {
      requireClinicCapability(actor, "lab_tracker.access");
      if (input.supplierType !== "lab" || await readSupplierType(actor, supplierId) !== "lab") throw new ClinicAuthorizationError(403, "clinic_access_denied", "Your clinic account does not have access to this action.");
    }
    return json({ supplier: await changeSupplier(actor, supplierId, input, command(request)) }, request, env);
  } catch (cause) { return supplierError(request, env, cause); }
}
