import { resolveClinicActor, ClinicAuthorizationError } from "../../auth/clinicAuth.service";
import { requireClinicCapability } from "../../auth/clinicAccess";
import type { TenantBoundEnv } from "../../../shared/env";
import { fail, json } from "../../../shared/http";
import { correctOperatingExpense, createOperatingExpense, listOperatingExpenses, OperatingExpenseDomainError, parseOperatingExpenseCorrectionInput, parseOperatingExpenseVoidInput, parseOperatingExpenseWriteInput, voidOperatingExpense } from "./operatingExpenses.service";

function operatingExpenseError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof OperatingExpenseDomainError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "operating_expense_unavailable", "The expense record is temporarily unavailable. Please try again later.");
}

async function requestBody(request: Request): Promise<unknown> {
  try { return await request.json(); }
  catch { throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "A valid JSON operating expense is required."); }
}

function command(request: Request) {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) throw new OperatingExpenseDomainError(422, "invalid_operating_expense_input", "An Idempotency-Key is required.");
  return { idempotencyKey, requestId: crypto.randomUUID() };
}

export async function getOperatingExpenseList(request: Request, env: TenantBoundEnv): Promise<Response> {
  try { const actor = await resolveClinicActor(request, env); requireClinicCapability(actor, "finance.manage"); return json({ operatingExpenses: await listOperatingExpenses(actor) }, request, env); }
  catch (cause) { return operatingExpenseError(request, env, cause); }
}

export async function postOperatingExpense(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ operatingExpense: await createOperatingExpense(actor, parseOperatingExpenseWriteInput(await requestBody(request)), command(request)) }, request, env, 201);
  } catch (cause) { return operatingExpenseError(request, env, cause); }
}

export async function postOperatingExpenseVoid(request: Request, env: TenantBoundEnv, operatingExpenseId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ operatingExpense: await voidOperatingExpense(actor, operatingExpenseId, parseOperatingExpenseVoidInput(await requestBody(request)), command(request)) }, request, env);
  } catch (cause) { return operatingExpenseError(request, env, cause); }
}

export async function postOperatingExpenseCorrection(request: Request, env: TenantBoundEnv, operatingExpenseId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ operatingExpense: await correctOperatingExpense(actor, operatingExpenseId, parseOperatingExpenseCorrectionInput(await requestBody(request)), command(request)) }, request, env, 201);
  } catch (cause) { return operatingExpenseError(request, env, cause); }
}
