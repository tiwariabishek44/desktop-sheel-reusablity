export function isTreatmentProgressRoute(pathname: string): boolean {
  return pathname === "/v1/treatment-progress";
}

export async function treatmentProgressRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  if (request.method !== "GET" || new URL(request.url).pathname !== "/v1/treatment-progress") return null;
  return json({ patients: await listTreatmentProgress(actor) }, request, env);
}
import type { TenantBoundEnv } from "../../shared/env";
import { json } from "../../shared/http";
import { listTreatmentProgress } from "../patients/internal/patientCare.service";
import type { PatientActor } from "../patients/internal/patientCareHttp";
