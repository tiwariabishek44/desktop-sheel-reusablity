import type { TenantBoundEnv } from "../../../shared/env";
import { fail } from "../../../shared/http";
import { resolveClinicActor } from "../../auth/clinicAuth.service";
import { followUpsRoute } from "../../follow-ups/followUps.routes";
import { treatmentProgressRoute } from "../../treatment-progress/treatmentProgress.routes";
import { workEntryRoute } from "../../work-entry/workEntry.routes";
import { patientBillingRoute } from "../billing/billing.routes";
import { patientChartsRoute } from "../charts/charts.routes";
import { patientNotesRoute } from "../notes/notes.routes";
import { patientPrescriptionsRoute } from "../prescriptions/prescriptions.routes";
import { patientRecordsRoute } from "../records/records.routes";
import { patientRegistrationRoute } from "../registration/registration.routes";
import { patientIntakeReviewRoute } from "../intake/patientIntake.controller";
import { patientRouteError } from "./patientCareHttp";

const patientRouteHandlers = [
  patientIntakeReviewRoute,
  patientRegistrationRoute,
  patientRecordsRoute,
  patientChartsRoute,
  patientPrescriptionsRoute,
  patientNotesRoute,
  patientBillingRoute,
  followUpsRoute,
  treatmentProgressRoute,
  workEntryRoute,
] as const;

export async function patientCareRoute(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    for (const route of patientRouteHandlers) {
      const response = await route(request, env, actor);
      if (response) return response;
    }
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  } catch (cause) {
    return patientRouteError(request, env, cause);
  }
}
