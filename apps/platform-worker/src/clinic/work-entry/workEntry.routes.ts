const complaintRoute = /^\/v1\/chief-complaints\/[0-9a-f-]{36}\/(work-entry(?:\/context)?|treatment-protocols|reopen|complete|status|delete)$/i;
const protocolCommandRoute = /^\/v1\/chief-complaints\/[0-9a-f-]{36}\/treatment-protocols\/[0-9a-f-]{36}\/(cancel|delete|stages(?:\/[0-9a-f-]{36}(?:\/cancel|\/delete)?)?)$/i;

export function isWorkEntryRoute(pathname: string): boolean {
  return pathname === "/v1/clinical-work/finalise" || pathname === "/v1/work-entry/commit" || pathname === "/v1/work-entry/cases" || complaintRoute.test(pathname) || protocolCommandRoute.test(pathname);
}

export async function workEntryRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const patientComplaintMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/complaints$/i);
  const patientCaseMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/cases$/i);
  const caseMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/work-entry$/i);
  const caseContextMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/work-entry\/context$/i);
  const protocolMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/treatment-protocols$/i);
  const protocolCancelMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/treatment-protocols\/([0-9a-f-]{36})\/cancel$/i);
  const protocolDeleteMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/treatment-protocols\/([0-9a-f-]{36})\/delete$/i);
  const stageAddMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/treatment-protocols\/([0-9a-f-]{36})\/stages$/i);
  const stageCancelMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/treatment-protocols\/([0-9a-f-]{36})\/stages\/([0-9a-f-]{36})\/cancel$/i);
  const stageDeleteMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/treatment-protocols\/([0-9a-f-]{36})\/stages\/([0-9a-f-]{36})\/delete$/i);
  const stageUpdateMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/treatment-protocols\/([0-9a-f-]{36})\/stages\/([0-9a-f-]{36})$/i);
  const caseDeleteMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/delete$/i);
  const reopenMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/reopen$/i);
  const completeMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/complete$/i);
  const statusMatch = pathname.match(/^\/v1\/chief-complaints\/([0-9a-f-]{36})\/status$/i);
  if (!isWorkEntryRoute(pathname) && !patientComplaintMatch && !patientCaseMatch) return null;
  requireClinicCapability(actor, "work_entry.access");
  if (request.method === "GET" && pathname === "/v1/work-entry/cases") return json({ cases: await listWorkEntryCases(actor) }, request, env);
  if (request.method === "GET" && caseContextMatch) {
    const workEntryCase = await readWorkEntryCase(actor, caseContextMatch[1]);
    const patientId = workEntryCase.patientId;
    const canReadLedger = hasClinicCapability(actor, "patient_billing_ledger.read");
    const [patient, ledger, odontogram, labSuppliers, periodontalChart, canalMeasurements, followUps] = await Promise.all([
      readPatientCore(actor, patientId),
      canReadLedger ? readPatientLedger(actor, patientId, null, null) : Promise.resolve(null),
      readPatientOdontogram(actor, patientId),
      hasClinicCapability(actor, "work_entry.access") ? listActiveLabSupplierOptions(actor) : Promise.resolve([]),
      readPatientPeriodontalChart(actor, patientId),
      readPatientCanalMeasurements(actor, patientId),
      hasClinicCapability(actor, "followups.access") ? listFollowUps(actor, null) : Promise.resolve([]),
    ]);
    return json({ context: {
      case: workEntryCase,
      patient,
      ledger,
      odontogram,
      labSuppliers,
      periodontalChart,
      canalMeasurements,
      followUps,
    } }, request, env);
  }
  if (request.method === "GET" && caseMatch) return json({ case: await readWorkEntryCase(actor, caseMatch[1]) }, request, env);
  if (request.method === "PUT" && caseMatch) {
    const input = parseWorkEntryCaseUpdateInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.case.update", patientCommandKey(request), input, (safety) => updateWorkEntryCase(actor, caseMatch[1], input, safety));
    const [patient, patientCase] = await Promise.all([readPatientCore(actor, input.patientId), readWorkEntryCase(actor, caseMatch[1])]);
    return json({ patient, case: patientCase }, request, env);
  }
  if (request.method === "POST" && protocolMatch) {
    const input = parseWorkEntryProtocolAddInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.protocol.add", patientCommandKey(request), input, (safety) => addWorkEntryProtocol(actor, protocolMatch[1], input, safety));
    return json({ case: await readWorkEntryCase(actor, protocolMatch[1]) }, request, env, 201);
  }
  if (request.method === "POST" && protocolCancelMatch) {
    const input = parseWorkEntryProtocolCancelInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.protocol.cancel", patientCommandKey(request), { chiefComplaintId: protocolCancelMatch[1], patientProtocolId: protocolCancelMatch[2], ...input }, (safety) => cancelWorkEntryProtocol(actor, protocolCancelMatch[1], protocolCancelMatch[2], input, safety));
    return json({ case: await readWorkEntryCase(actor, protocolCancelMatch[1]) }, request, env);
  }
  if (request.method === "POST" && protocolDeleteMatch) {
    const input = parseWorkEntryMaintenanceInput(await patientBody(request));
    const result = await runPatientCommand(actor, "clinic.work_entry.protocol.delete", patientCommandKey(request), { chiefComplaintId: protocolDeleteMatch[1], patientProtocolId: protocolDeleteMatch[2], ...input }, (safety) => deleteWorkEntryProtocol(actor, protocolDeleteMatch[1], protocolDeleteMatch[2], input, safety));
    return json({ ...result, case: await readWorkEntryCase(actor, protocolDeleteMatch[1]) }, request, env);
  }
  if (request.method === "POST" && stageAddMatch) {
    const input = parseWorkEntryStageAddInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.protocol_stage.add", patientCommandKey(request), { chiefComplaintId: stageAddMatch[1], patientProtocolId: stageAddMatch[2], ...input }, (safety) => addWorkEntryStage(actor, stageAddMatch[1], stageAddMatch[2], input, safety));
    return json({ case: await readWorkEntryCase(actor, stageAddMatch[1]) }, request, env, 201);
  }
  if (request.method === "POST" && stageCancelMatch) {
    const input = parseWorkEntryStageCancelInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.protocol_stage.cancel", patientCommandKey(request), { chiefComplaintId: stageCancelMatch[1], patientProtocolId: stageCancelMatch[2], stageId: stageCancelMatch[3], ...input }, (safety) => cancelWorkEntryStage(actor, stageCancelMatch[1], stageCancelMatch[2], stageCancelMatch[3], input, safety));
    return json({ case: await readWorkEntryCase(actor, stageCancelMatch[1]) }, request, env);
  }
  if (request.method === "PATCH" && stageUpdateMatch) {
    const input = parseWorkEntryStageUpdateInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.protocol_stage.update", patientCommandKey(request), { chiefComplaintId: stageUpdateMatch[1], patientProtocolId: stageUpdateMatch[2], stageId: stageUpdateMatch[3], ...input }, (safety) => updatePendingWorkEntryStage(actor, stageUpdateMatch[1], stageUpdateMatch[2], stageUpdateMatch[3], input, safety));
    return json({ case: await readWorkEntryCase(actor, stageUpdateMatch[1]) }, request, env);
  }
  if (request.method === "POST" && stageDeleteMatch) {
    const input = parseWorkEntryStageDeleteInput(await patientBody(request));
    const result = await runPatientCommand(actor, "clinic.work_entry.protocol_stage.delete", patientCommandKey(request), { chiefComplaintId: stageDeleteMatch[1], patientProtocolId: stageDeleteMatch[2], stageId: stageDeleteMatch[3], ...input }, (safety) => deleteWorkEntryStage(actor, stageDeleteMatch[1], stageDeleteMatch[2], stageDeleteMatch[3], input, safety));
    return json({ ...result, case: await readWorkEntryCase(actor, stageDeleteMatch[1]) }, request, env);
  }
  if (request.method === "POST" && caseDeleteMatch) {
    const input = parseWorkEntryMaintenanceInput(await patientBody(request));
    const result = await runPatientCommand(actor, "clinic.work_entry.case.delete", patientCommandKey(request), { chiefComplaintId: caseDeleteMatch[1], ...input }, (safety) => deleteWorkEntryCase(actor, env, caseDeleteMatch[1], input, safety));
    return json(result, request, env);
  }
  if (request.method === "POST" && reopenMatch) {
    const input = parseWorkEntryCaseStatusInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.case.reopen", patientCommandKey(request), input, (safety) => reopenWorkEntryCase(actor, reopenMatch[1], input, safety));
    return json({ case: await readWorkEntryCase(actor, reopenMatch[1]) }, request, env, 201);
  }
  if (request.method === "POST" && completeMatch) {
    const input = parseWorkEntryCaseStatusInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.case.complete", patientCommandKey(request), input, (safety) => completeWorkEntryCase(actor, completeMatch[1], input, safety));
    return json({ case: await readWorkEntryCase(actor, completeMatch[1]) }, request, env, 201);
  }
  if (request.method === "POST" && statusMatch) {
    const input = parseCaseStatusUpdateInput(await patientBody(request));
    await runPatientCommand(actor, "clinic.work_entry.case.status.update", patientCommandKey(request), input, (safety) => updateCaseStatus(actor, statusMatch[1], input, safety));
    return json({ case: await readWorkEntryCase(actor, statusMatch[1]) }, request, env, 201);
  }
  if (request.method === "POST" && patientComplaintMatch) {
    const input = parsePatientComplaintPlanInput(await patientBody(request));
    const complaint = await runPatientCommand(actor, "clinic.patient_complaint_plan.create", patientCommandKey(request), input, (safety) => openPatientComplaintPlan(actor, patientComplaintMatch[1], input, safety));
    return json({ complaint }, request, env, 201);
  }
  if (request.method === "POST" && patientCaseMatch) {
    const input = parsePatientCaseInput(await patientBody(request));
    const patientCase = await runPatientCommand(actor, "clinic.patient_case.create", patientCommandKey(request), input, (safety) => openPatientCase(actor, patientCaseMatch[1], input, safety));
    return json({ case: patientCase }, request, env, 201);
  }
  if (request.method === "POST" && pathname === "/v1/clinical-work/finalise") {
    const input = parseClinicalWorkFinalisationInput(await patientBody(request));
    const finalisation = await runPatientCommand(actor, "clinic.clinical_work.finalise", patientCommandKey(request), input, (safety) => finaliseClinicalWork(actor, input, safety));
    return json({ finalisation }, request, env, 201);
  }
  if (request.method === "POST" && pathname === "/v1/work-entry/commit") {
    const input = parseWorkEntryCommitInput(await patientBody(request));
    const commit = await runPatientCommand(actor, "clinic.work_entry.commit", patientCommandKey(request), input, (safety) => commitWorkEntry(actor, input, safety));
    return json({ commit }, request, env, 201);
  }
  return null;
}
import type { TenantBoundEnv } from "../../shared/env";
import { json } from "../../shared/http";
import { hasClinicCapability, requireClinicCapability } from "../auth/clinicAccess";
import { listActiveLabSupplierOptions } from "../finance/suppliers/suppliers.service";
import { deleteWorkEntryCase, deleteWorkEntryProtocol, deleteWorkEntryStage, parseWorkEntryMaintenanceInput, parseWorkEntryStageDeleteInput, parseWorkEntryStageUpdateInput, updatePendingWorkEntryStage } from "../patients/internal/patientCaseMaintenance.service";
import { addWorkEntryProtocol, addWorkEntryStage, cancelWorkEntryProtocol, cancelWorkEntryStage, commitWorkEntry, completeWorkEntryCase, finaliseClinicalWork, listFollowUps, listWorkEntryCases, openPatientCase, openPatientComplaintPlan, parseCaseStatusUpdateInput, parseClinicalWorkFinalisationInput, parsePatientCaseInput, parsePatientComplaintPlanInput, parseWorkEntryCaseStatusInput, parseWorkEntryCaseUpdateInput, parseWorkEntryCommitInput, parseWorkEntryProtocolAddInput, parseWorkEntryProtocolCancelInput, parseWorkEntryStageAddInput, parseWorkEntryStageCancelInput, readPatientCanalMeasurements, readPatientCore, readPatientLedger, readPatientOdontogram, readPatientPeriodontalChart, readWorkEntryCase, reopenWorkEntryCase, updateCaseStatus, updateWorkEntryCase } from "../patients/internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../patients/internal/patientCareHttp";
