const patientNotesPattern = /^\/v1\/patients\/[0-9a-f-]{36}\/notes$/i;
const noteCommandRoute = /^\/v1\/patient-notes\/[0-9a-f-]{36}\/withdraw$/i;

export function isPatientNotesRoute(pathname: string): boolean {
  return pathname === "/v1/patient-notes" || patientNotesPattern.test(pathname) || noteCommandRoute.test(pathname);
}

export async function patientNotesRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const patientMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/notes$/i);
  const withdrawMatch = pathname.match(/^\/v1\/patient-notes\/([0-9a-f-]{36})\/withdraw$/i);
  if (request.method === "GET" && patientMatch) return json({ notes: await readPatientNotes(actor, patientMatch[1]) }, request, env);
  if (request.method === "POST" && pathname === "/v1/patient-notes") {
    const input = parsePatientNoteCreateInput(await patientBody(request));
    const note = await runPatientCommand(actor, "clinic.patient_note.create", patientCommandKey(request), input, (safety) => createPatientNote(actor, input, safety));
    return json({ note }, request, env, 201);
  }
  if (request.method === "POST" && withdrawMatch) {
    const input = parsePatientNoteWithdrawInput(await patientBody(request));
    const note = await runPatientCommand(actor, "clinic.patient_note.withdraw", patientCommandKey(request), { patientNoteId: withdrawMatch[1], ...input }, (safety) => withdrawPatientNote(actor, withdrawMatch[1], input, safety));
    return json({ note }, request, env);
  }
  return null;
}
import type { TenantBoundEnv } from "../../../shared/env";
import { json } from "../../../shared/http";
import { createPatientNote, parsePatientNoteCreateInput, parsePatientNoteWithdrawInput, readPatientNotes, withdrawPatientNote } from "../internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../internal/patientCareHttp";
