const followUpCommandRoute = /^\/v1\/follow-ups\/[0-9a-f-]{36}(?:\/(contact-events|toggle|schedule|caught|cancel))?$/i;
const patientFollowUpsRoute = /^\/v1\/patients\/[0-9a-f-]{36}\/follow-ups$/i;

export function isFollowUpsRoute(pathname: string): boolean {
  return pathname === "/v1/follow-ups" || followUpCommandRoute.test(pathname) || patientFollowUpsRoute.test(pathname);
}

export async function followUpsRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const url = new URL(request.url);
  const patientMatch = url.pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/follow-ups$/i);
  const contactMatch = url.pathname.match(/^\/v1\/follow-ups\/([0-9a-f-]{36})\/contact-events$/i);
  const toggleMatch = url.pathname.match(/^\/v1\/follow-ups\/([0-9a-f-]{36})\/toggle$/i);
  const scheduleMatch = url.pathname.match(/^\/v1\/follow-ups\/([0-9a-f-]{36})\/schedule$/i);
  const itemMatch = url.pathname.match(/^\/v1\/follow-ups\/([0-9a-f-]{36})$/i);
  const caughtMatch = url.pathname.match(/^\/v1\/follow-ups\/([0-9a-f-]{36})\/caught$/i);
  const cancelMatch = url.pathname.match(/^\/v1\/follow-ups\/([0-9a-f-]{36})\/cancel$/i);
  if (request.method === "GET" && url.pathname === "/v1/follow-ups") return json({ followUps: await listFollowUps(actor, url.searchParams.get("date")) }, request, env);
  if (request.method === "GET" && patientMatch) return json({ followUps: await listPatientFollowUps(actor, patientMatch[1]) }, request, env);
  if (request.method === "POST" && url.pathname === "/v1/follow-ups") {
    const input = parseFollowUpCreateInput(await patientBody(request));
    const followUp = await runPatientCommand(actor, "clinic.follow_up.create", patientCommandKey(request), input, (safety) => createPatientFollowUp(actor, input, safety));
    return json({ followUp }, request, env, 201);
  }
  if (request.method === "POST" && contactMatch) {
    const input = parseFollowUpContactEventInput(await patientBody(request));
    const event = await runPatientCommand(actor, "clinic.follow_up.contact.record", patientCommandKey(request), input, (safety) => recordFollowUpContactEvent(actor, contactMatch[1], input, safety));
    return json({ event }, request, env, 201);
  }
  if (request.method === "PATCH" && toggleMatch) {
    const input = parseFollowUpToggleInput(await patientBody(request));
    return json({ followUp: await runPatientCommand(actor, "clinic.follow_up.toggle", patientCommandKey(request), input, (safety) => toggleFollowUp(actor, toggleMatch[1], input, safety)) }, request, env);
  }
  if (request.method === "PATCH" && scheduleMatch) {
    const input = parseFollowUpScheduleInput(await patientBody(request));
    return json({ followUp: await runPatientCommand(actor, "clinic.follow_up.reschedule", patientCommandKey(request), input, (safety) => rescheduleFollowUp(actor, scheduleMatch[1], input, safety)) }, request, env);
  }
  if (request.method === "PATCH" && itemMatch) {
    const input = parseFollowUpUpdateInput(await patientBody(request));
    return json({ followUp: await runPatientCommand(actor, "clinic.follow_up.update", patientCommandKey(request), input, (safety) => updateFollowUp(actor, itemMatch[1], input, safety)) }, request, env);
  }
  if (request.method === "POST" && caughtMatch) {
    const input = await patientBody(request) as { expectedRowVersion?: unknown };
    const expectedRowVersion = Number(input.expectedRowVersion);
    if (!Number.isInteger(expectedRowVersion) || expectedRowVersion < 1) throw new PatientCareError(422, "invalid_patient_input", "expectedRowVersion is required.");
    return json({ followUp: await runPatientCommand(actor, "clinic.follow_up.catch", patientCommandKey(request), { expectedRowVersion }, (safety) => catchFollowUp(actor, caughtMatch[1], expectedRowVersion, safety)) }, request, env);
  }
  if (request.method === "POST" && cancelMatch) {
    const { reason, expectedRowVersion } = parseFollowUpCancelInput(await patientBody(request));
    return json({ followUp: await runPatientCommand(actor, "clinic.follow_up.cancel", patientCommandKey(request), { followUpId: cancelMatch[1], reason, expectedRowVersion }, (safety) => cancelFollowUp(actor, cancelMatch[1], reason, expectedRowVersion, safety)) }, request, env);
  }
  return null;
}
import type { TenantBoundEnv } from "../../shared/env";
import { json } from "../../shared/http";
import { cancelFollowUp, catchFollowUp, createPatientFollowUp, listFollowUps, listPatientFollowUps, parseFollowUpCancelInput, parseFollowUpContactEventInput, parseFollowUpCreateInput, parseFollowUpScheduleInput, parseFollowUpToggleInput, parseFollowUpUpdateInput, PatientCareError, recordFollowUpContactEvent, rescheduleFollowUp, toggleFollowUp, updateFollowUp } from "../patients/internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../patients/internal/patientCareHttp";
