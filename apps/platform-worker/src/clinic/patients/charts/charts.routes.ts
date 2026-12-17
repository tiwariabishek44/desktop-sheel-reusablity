const chartsRoute = /^\/v1\/patients\/[0-9a-f-]{36}\/(odontogram|periodontal-chart|canal-measurements)$/i;

export function isPatientChartsRoute(pathname: string): boolean {
  return chartsRoute.test(pathname);
}

export async function patientChartsRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const odontogramMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/odontogram$/i);
  const periodontalMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/periodontal-chart$/i);
  const canalMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/canal-measurements$/i);
  if (request.method === "GET" && odontogramMatch) return json({ marks: await readPatientOdontogram(actor, odontogramMatch[1]) }, request, env);
  if (request.method === "PUT" && odontogramMatch) {
    const input = parseOdontogramSaveInput(await patientBody(request));
    const marks = await runPatientCommand(actor, "clinic.patient.odontogram.save", patientCommandKey(request), input, (safety) => savePatientOdontogram(actor, odontogramMatch[1], input, safety));
    return json({ marks }, request, env);
  }
  if (request.method === "GET" && periodontalMatch) return json({ chart: await readPatientPeriodontalChart(actor, periodontalMatch[1]) }, request, env);
  if (request.method === "PUT" && periodontalMatch) {
    const input = parsePeriodontalChartSaveInput(await patientBody(request));
    if (input.patientId !== periodontalMatch[1]) throw new PatientCareError(422, "invalid_patient_input", "The chart patient does not match the URL.");
    const chart = await runPatientCommand(actor, "clinic.patient.periodontal_chart.save", patientCommandKey(request), input, (safety) => savePatientPeriodontalChart(actor, input, safety));
    return json({ chart }, request, env);
  }
  if (request.method === "GET" && canalMatch) return json({ sessions: await readPatientCanalMeasurements(actor, canalMatch[1]) }, request, env);
  if (request.method === "POST" && canalMatch) {
    const input = parseCanalMeasurementSaveInput(await patientBody(request));
    if (input.patientId !== canalMatch[1]) throw new PatientCareError(422, "invalid_patient_input", "The canal record patient does not match the URL.");
    const session = await runPatientCommand(actor, "clinic.patient.canal_measurement.save", patientCommandKey(request), input, (safety) => savePatientCanalMeasurement(actor, input, safety));
    return json({ session }, request, env, 201);
  }
  return null;
}
import type { TenantBoundEnv } from "../../../shared/env";
import { json } from "../../../shared/http";
import { parseCanalMeasurementSaveInput, parseOdontogramSaveInput, parsePeriodontalChartSaveInput, PatientCareError, readPatientCanalMeasurements, readPatientOdontogram, readPatientPeriodontalChart, savePatientCanalMeasurement, savePatientOdontogram, savePatientPeriodontalChart } from "../internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../internal/patientCareHttp";
