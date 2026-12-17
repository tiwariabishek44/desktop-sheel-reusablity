import type { TenantBoundEnv } from "../../shared/env";
import { fail, json } from "../../shared/http";
import { ClinicAuthorizationError, resolveClinicActor } from "../auth/clinicAuth.service";
import { AccountManagementError, changeClinicUserPassword, createClinicUser, listClinicUsers, parseClinicProfileUpdate, readClinicProfile, updateClinicProfile, updateClinicUser } from "./accountManagement.service";

const readBody = async (request: Request): Promise<unknown> => {
  try { return await request.json(); } catch { throw new AccountManagementError(422, "invalid_account_input", "A valid JSON body is required."); }
};

const command = (request: Request) => {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) throw new AccountManagementError(422, "invalid_account_input", "An Idempotency-Key is required.");
  return { idempotencyKey, requestId: crypto.randomUUID() };
};

export async function accountManagementRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  const url = new URL(request.url);
  const userMatch = url.pathname.match(/^\/v1\/clinic\/users\/([0-9a-f-]{36})$/i);
  const passwordMatch = url.pathname.match(/^\/v1\/clinic\/users\/([0-9a-f-]{36})\/password$/i);
  try {
    const actor = await resolveClinicActor(request, env);
    if (request.method === "GET" && url.pathname === "/v1/clinic/profile") return json({ profile: await readClinicProfile(actor) }, request, env);
    if (request.method === "PATCH" && url.pathname === "/v1/clinic/profile") return json({ profile: await updateClinicProfile(actor, parseClinicProfileUpdate(await readBody(request)), command(request)) }, request, env);
    if (request.method === "GET" && url.pathname === "/v1/clinic/users") return json({ users: await listClinicUsers(actor, env) }, request, env);
    if (request.method === "POST" && url.pathname === "/v1/clinic/users") return json({ user: await createClinicUser(actor, env, await readBody(request), command(request)) }, request, env, 201);
    if (request.method === "PATCH" && userMatch) return json({ user: await updateClinicUser(actor, env, userMatch[1], await readBody(request), command(request)) }, request, env);
    if (request.method === "POST" && passwordMatch) return json(await changeClinicUserPassword(actor, env, passwordMatch[1], await readBody(request), command(request)), request, env);
    return fail(request, env, 404, "not_found", "Route not found.");
  } catch (cause) {
    if (cause instanceof ClinicAuthorizationError || cause instanceof AccountManagementError) return fail(request, env, cause.status, cause.code, cause.message);
    return fail(request, env, 500, "account_management_unavailable", "Account management is temporarily unavailable.");
  }
}
