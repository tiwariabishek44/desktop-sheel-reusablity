import { resolveClinicActor, ClinicAuthorizationError } from "../../auth/clinicAuth.service";
import { hasClinicCapability, requireClinicCapability } from "../../auth/clinicAccess";
import type { TenantBoundEnv } from "../../../shared/env";
import { fail, json } from "../../../shared/http";
import { createMoneyAccount, createMoneyTransfer, getMoneyAccountStatement as readMoneyAccountStatement, listActiveMoneyAccounts, listMoneyAccounts, MoneyAccountError, parseMoneyAccountPatchInput, parseMoneyAccountWriteInput, parseMoneyTransferWriteInput, updateMoneyAccount, voidMoneyTransfer } from "./moneyAccounts.service";

function moneyAccountError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof MoneyAccountError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "money_accounts_unavailable", "Clinic money accounts are temporarily unavailable. Please try again later.");
}

async function body(request: Request): Promise<unknown> {
  try { return await request.json(); }
  catch { throw new MoneyAccountError(422, "invalid_money_account_input", "A valid JSON request is required."); }
}

function command(request: Request) {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) throw new MoneyAccountError(422, "invalid_money_account_input", "An Idempotency-Key is required.");
  return { idempotencyKey, requestId: crypto.randomUUID() };
}

export async function getMoneyAccounts(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ moneyAccounts: await listMoneyAccounts(actor) }, request, env);
  } catch (cause) { return moneyAccountError(request, env, cause); }
}

export async function getActiveMoneyAccounts(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    if (!hasClinicCapability(actor, "finance.manage")) requireClinicCapability(actor, "patient_payments.collect");
    return json({ moneyAccounts: await listActiveMoneyAccounts(actor) }, request, env);
  } catch (cause) { return moneyAccountError(request, env, cause); }
}

export async function postMoneyAccount(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    const account = await createMoneyAccount(actor, parseMoneyAccountWriteInput(await body(request)), command(request));
    return json({ moneyAccount: account }, request, env, 201);
  } catch (cause) { return moneyAccountError(request, env, cause); }
}

export async function patchMoneyAccount(request: Request, env: TenantBoundEnv, id: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    const account = await updateMoneyAccount(actor, id, parseMoneyAccountPatchInput(await body(request)), command(request));
    return json({ moneyAccount: account }, request, env);
  } catch (cause) { return moneyAccountError(request, env, cause); }
}

export async function getMoneyAccountStatement(request: Request, env: TenantBoundEnv, id: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ statement: await readMoneyAccountStatement(actor, id) }, request, env);
  } catch (cause) { return moneyAccountError(request, env, cause); }
}

export async function postMoneyTransfer(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    const transfer = await createMoneyTransfer(actor, parseMoneyTransferWriteInput(await body(request)), command(request));
    return json({ moneyTransfer: transfer }, request, env, 201);
  } catch (cause) { return moneyAccountError(request, env, cause); }
}

export async function postMoneyTransferVoid(request: Request, env: TenantBoundEnv, id: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    const transfer = await voidMoneyTransfer(actor, id, await body(request), command(request));
    return json({ moneyTransfer: transfer }, request, env);
  } catch (cause) { return moneyAccountError(request, env, cause); }
}
