import type { TenantBoundEnv } from "../../shared/env";
import { fail, json } from "../../shared/http";
import { ClinicAuthorizationError, resolveClinicActor } from "./clinicAuth.service";
import { switchWorkspaceRole, WorkspaceRoleError } from "./workspaceRole.service";

async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new WorkspaceRoleError(422, "invalid_workspace_role", "A valid JSON body is required.");
  }
}

function failure(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError || cause instanceof WorkspaceRoleError) {
    return fail(request, env, cause.status, cause.code, cause.message);
  }
  return fail(request, env, 500, "workspace_role_unavailable", "Workspace role switching is temporarily unavailable.");
}

export async function workspaceRoleRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (request.method !== "PUT") return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  if (path !== "/v1/clinic/workspace-role") {
    return fail(request, env, 404, "not_found", "Route not found.");
  }
  try {
    const actor = await resolveClinicActor(request, env);
    const body = await readBody(request);
    return json({ workspace: await switchWorkspaceRole(actor, env, body) }, request, env);
  } catch (cause) {
    return failure(request, env, cause);
  }
}
