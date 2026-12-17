const patientRecordsPattern = /^\/v1\/patients\/[0-9a-f-]{36}\/(ledger|treatment-plans|timeline)$/i;

export function isPatientRecordsRoute(pathname: string): boolean {
  return patientRecordsPattern.test(pathname);
}

export async function patientRecordsRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  if (request.method !== "GET") return null;
  const pathname = new URL(request.url).pathname;
  const treatmentPlansMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/treatment-plans$/i);
  if (treatmentPlansMatch) return json({ treatmentPlans: await readPatientTreatmentPlans(actor, treatmentPlansMatch[1]) }, request, env);
  const timelineMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/timeline$/i);
  if (timelineMatch) return json({ timeline: await readPatientTimeline(actor, timelineMatch[1]) }, request, env);
  return null;
}
import type { TenantBoundEnv } from "../../../shared/env";
import { json } from "../../../shared/http";
import { readPatientTimeline, readPatientTreatmentPlans } from "../internal/patientCare.service";
import type { PatientActor } from "../internal/patientCareHttp";
