import type { TenantBoundEnv } from "../../shared/env";
import { fail, json } from "../../shared/http";
import { ClinicCommandError, idempotencyKey, idempotentClinicCommand, recordClinicAudit } from "../../shared/clinicCommands";
import { resolveClinicActor } from "../auth/clinicAuth.service";
import { ClinicAuthorizationError, requireClinicCapability } from "../auth/clinicAccess";
import {
  createTreatmentProtocol,
  getTreatmentProtocol,
  listTreatmentProtocols,
  parseProtocolInput,
  TreatmentProtocolError,
  updateTreatmentProtocol,
} from "./treatmentProtocols.service";

async function requestBody(request: Request): Promise<unknown> {
  try { return await request.json(); } catch { return null; }
}

function protocolIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/v1\/treatment-protocols\/([0-9a-f-]{36})$/i);
  return match ? match[1] : null;
}

function errorResponse(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof ClinicCommandError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof TreatmentProtocolError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "clinic_unavailable", "Treatment protocols are unavailable. Please try again later.");
}

export async function treatmentProtocolsRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  const { pathname } = new URL(request.url);
  const isCollection = pathname === "/v1/treatment-protocols";
  const protocolId = protocolIdFromPath(pathname);
  if (!isCollection && !protocolId) return fail(request, env, 404, "not_found", "Route not found.");
  try {
    const actor = await resolveClinicActor(request, env);
    if (request.method === "GET" && isCollection) {
      requireClinicCapability(actor, "treatment_protocols.reference.read");
      return json({ treatmentProtocols: await listTreatmentProtocols(actor) }, request, env);
    }
    if (request.method === "POST" && isCollection) {
      requireClinicCapability(actor, "treatment_protocols.manage");
      const input = parseProtocolInput(await requestBody(request));
      const protocol = await idempotentClinicCommand(actor, "clinic.treatment_protocol.create", idempotencyKey(request), input, async () => {
        const created = await createTreatmentProtocol(actor, input);
        await recordClinicAudit(actor, "treatment_protocol_created", "treatment_protocol", created.protocolId, { active: created.active, stageCount: created.stages.length });
        return created;
      });
      return json({ treatmentProtocol: protocol }, request, env, 201);
    }
    if (request.method === "GET" && protocolId) {
      requireClinicCapability(actor, "treatment_protocols.reference.read");
      return json({ treatmentProtocol: await getTreatmentProtocol(actor, protocolId) }, request, env);
    }
    if (request.method === "PUT" && protocolId) {
      requireClinicCapability(actor, "treatment_protocols.manage");
      const input = parseProtocolInput(await requestBody(request), true);
      const protocol = await idempotentClinicCommand(actor, `clinic.treatment_protocol.update.${protocolId}`, idempotencyKey(request), input, async () => {
        const updated = await updateTreatmentProtocol(actor, protocolId, input);
        await recordClinicAudit(actor, "treatment_protocol_updated", "treatment_protocol", updated.protocolId, { active: updated.active, stageCount: updated.stages.length });
        return updated;
      });
      return json({ treatmentProtocol: protocol }, request, env);
    }
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  } catch (cause) {
    return errorResponse(request, env, cause);
  }
}
