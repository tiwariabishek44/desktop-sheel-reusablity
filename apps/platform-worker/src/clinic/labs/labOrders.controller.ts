import { resolveClinicActor, ClinicAuthorizationError } from "../auth/clinicAuth.service";
import { requireClinicCapability } from "../auth/clinicAccess";
import type { TenantBoundEnv } from "../../shared/env";
import { fail, json } from "../../shared/http";
import { assignLabRequest, changeLabOrder, createLabOrder, createLabRequest, LabOrderDomainError, listLabOrders, parseLabOrderAssignmentInput, parseLabOrderCreateInput, parseLabRequestCreateInput, parseLabOrderUpdateInput } from "./labOrders.service";

function error(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof LabOrderDomainError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "lab_order_unavailable", "The lab tracker is temporarily unavailable. Please try again later.");
}
function command(request: Request) {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) throw new LabOrderDomainError(422, "invalid_lab_order_input", "An Idempotency-Key is required.");
  return { idempotencyKey, requestId: crypto.randomUUID() };
}
async function body(request: Request): Promise<unknown> { try { return await request.json(); } catch { throw new LabOrderDomainError(422, "invalid_lab_order_input", "A valid JSON lab order is required."); } }

export async function getLabOrderList(request: Request, env: TenantBoundEnv, patientId?: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "lab_tracker.access");
    return json({ labOrders: await listLabOrders(actor, patientId) }, request, env);
  }
  catch (cause) { return error(request, env, cause); }
}
export async function postLabOrder(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "lab_tracker.access");
    const input = parseLabOrderCreateInput(await body(request));
    return json({ labOrder: await createLabOrder(actor, input, command(request)) }, request, env, 201);
  }
  catch (cause) { return error(request, env, cause); }
}
export async function postLabRequest(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "lab_requests.create");
    const input = parseLabRequestCreateInput(await body(request));
    return json({ labOrder: await createLabRequest(actor, input, command(request)) }, request, env, 201);
  }
  catch (cause) { return error(request, env, cause); }
}
export async function postLabOrderAssignment(request: Request, env: TenantBoundEnv, labOrderId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "lab_tracker.access");
    const input = parseLabOrderAssignmentInput(await body(request));
    return json({ labOrder: await assignLabRequest(actor, labOrderId, input, command(request)) }, request, env);
  }
  catch (cause) { return error(request, env, cause); }
}
export async function patchLabOrder(request: Request, env: TenantBoundEnv, labOrderId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "lab_tracker.access");
    const input = parseLabOrderUpdateInput(await body(request));
    return json({ labOrder: await changeLabOrder(actor, labOrderId, input, command(request)) }, request, env);
  }
  catch (cause) { return error(request, env, cause); }
}
