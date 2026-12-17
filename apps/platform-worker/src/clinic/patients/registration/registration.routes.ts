import type { TenantBoundEnv } from "../../../shared/env";
import { json } from "../../../shared/http";
import { parsePatientIntakeInput, parsePatientProfileUpdateInput, readPatientCore, readPatientRegistrationContext, registerPatient, searchPatients, updatePatientProfile } from "../internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../internal/patientCareHttp";

const id = "[0-9a-f-]{36}";
const patientRoute = new RegExp(`^/v1/patients/${id}/(core|profile|complaints|cases)$`, "i");

export function isPatientRegistrationRoute(pathname: string): boolean {
  return pathname === "/v1/patients" || pathname === "/v1/patient-intakes" || pathname === "/v1/patient-intakes/context"
    || /^\/v1\/patient-intakes\/pending(?:\/[0-9a-f-]{36}(?:\/approve)?)?$/i.test(pathname)
    || patientRoute.test(pathname);
}

export async function patientRegistrationRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const url = new URL(request.url);
  const coreMatch = url.pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/core$/i);
  const patientProfileMatch = url.pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/profile$/i);
  if (request.method === "GET" && url.pathname === "/v1/patients") {
    const rawLimit = url.searchParams.get("limit");
    return json(await searchPatients(actor, {
      query: url.searchParams.get("q") ?? "",
      cursor: url.searchParams.get("cursor"),
      limit: rawLimit === null ? 10 : Number(rawLimit),
      cohort: (url.searchParams.get("cohort") ?? "all") as "all" | "new" | "regular",
      monthStart: url.searchParams.get("monthStart"),
      monthEnd: url.searchParams.get("monthEnd"),
    }), request, env);
  }
  if (request.method === "POST" && url.pathname === "/v1/patient-intakes") {
    const input = parsePatientIntakeInput(await patientBody(request));
    const patient = await runPatientCommand(actor, "clinic.patient_intake.create", patientCommandKey(request), input, (safety) => registerPatient(actor, input, safety));
    return json({ patient }, request, env, 201);
  }
  if (request.method === "GET" && url.pathname === "/v1/patient-intakes/context") {
    return json({ context: await readPatientRegistrationContext(actor) }, request, env);
  }
  if (request.method === "GET" && coreMatch) return json({ patient: await readPatientCore(actor, coreMatch[1]) }, request, env);
  if (request.method === "PUT" && patientProfileMatch) {
    const input = parsePatientProfileUpdateInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.patient.profile.update", patientCommandKey(request), { patientId: patientProfileMatch[1], ...input }, (safety) => updatePatientProfile(actor, patientProfileMatch[1], input, safety));
    return json({ patient: await readPatientCore(actor, patientProfileMatch[1]) }, request, env);
  }
  return null;
}
