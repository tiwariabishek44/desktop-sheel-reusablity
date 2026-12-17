const patientPrescriptionsPattern = /^\/v1\/patients\/[0-9a-f-]{36}\/prescriptions$/i;
const prescriptionCommandRoute = /^\/v1\/prescriptions\/[0-9a-f-]{36}\/(withdraw|correct)$/i;

export function isPatientPrescriptionsRoute(pathname: string): boolean {
  return pathname === "/v1/prescriptions" || patientPrescriptionsPattern.test(pathname) || prescriptionCommandRoute.test(pathname);
}

export async function patientPrescriptionsRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const patientMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/prescriptions$/i);
  const withdrawMatch = pathname.match(/^\/v1\/prescriptions\/([0-9a-f-]{36})\/withdraw$/i);
  const correctMatch = pathname.match(/^\/v1\/prescriptions\/([0-9a-f-]{36})\/correct$/i);
  if (request.method === "GET" && patientMatch) return json({ prescriptions: await readPatientPrescriptions(actor, patientMatch[1]) }, request, env);
  if (request.method === "POST" && pathname === "/v1/prescriptions") {
    const input = parsePrescriptionCreateInput(await patientBody(request));
    const prescription = await runPatientCommand(actor, "clinic.patient_prescription.create", patientCommandKey(request), input, (safety) => createPatientPrescription(actor, input, safety));
    return json({ prescription }, request, env, 201);
  }
  if (request.method === "POST" && withdrawMatch) {
    const input = parsePrescriptionWithdrawalInput(await patientBody(request));
    const prescription = await runPatientCommand(actor, "clinic.patient_prescription.withdraw", patientCommandKey(request), { prescriptionId: withdrawMatch[1], ...input }, (safety) => withdrawPatientPrescription(actor, withdrawMatch[1], input, safety));
    return json({ prescription }, request, env);
  }
  if (request.method === "POST" && correctMatch) {
    const input = parsePrescriptionCorrectionInput(await patientBody(request));
    const prescription = await runPatientCommand(actor, "clinic.patient_prescription.correct", patientCommandKey(request), { prescriptionId: correctMatch[1], ...input }, (safety) => correctPatientPrescription(actor, correctMatch[1], input, safety));
    return json({ prescription }, request, env, 201);
  }
  return null;
}
import type { TenantBoundEnv } from "../../../shared/env";
import { json } from "../../../shared/http";
import { correctPatientPrescription, createPatientPrescription, parsePrescriptionCorrectionInput, parsePrescriptionCreateInput, parsePrescriptionWithdrawalInput, readPatientPrescriptions, withdrawPatientPrescription } from "../internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../internal/patientCareHttp";
