import { ClinicProfileWorkspace, UserManagementWorkspace } from "@/features/clinic-settings";
import { ClinicCareWorkspace, isClinicCareArea } from "@/features/clinical-care";
import { FinanceWorkspace, isFinanceArea } from "@/features/finance";
import { StaffDirectory } from "@/features/staff";
import { TreatmentProtocols } from "@/features/treatment-protocols";
import type { ClinicArea, ClinicRouteState } from "./routing/clinicRouteState";
import type { ClinicSession } from "./session/types";

type Props = {
  allowed: boolean;
  area: ClinicArea;
  route: ClinicRouteState;
  session: ClinicSession;
  onClinicProfileSaved: (profile: { displayName: string; timezone: string; currency: string }) => void;
  onNavigate: (area: string) => void;
  onOpenPatientRecord: (patientId: string) => void;
  onClosePatientRecord: () => void;
};

export function ClinicFeatureOutlet({ allowed, area, route, session, onClinicProfileSaved, onNavigate, onOpenPatientRecord, onClosePatientRecord }: Props) {
  if (!allowed) {
    return <section className="clinicContent comingSoonContent" role="alert">
      <header className="clinicHeader" data-clinic-page-header><div><p className="eyebrow">Access management</p><h1>Access restricted</h1><p>Your clinic role does not have access to this workspace.</p></div></header>
      <section className="comingSoonPanel"><p>Choose an available workspace from the navigation.</p><button className="primaryAction" type="button" onClick={() => onNavigate("Follow-ups")}>Open Follow-ups</button></section>
    </section>;
  }

  if (area === "Staff") return <StaffDirectory />;
  if (area === "Treatment Protocols") return <TreatmentProtocols />;
  if (area === "Clinic profile") return <ClinicProfileWorkspace role={session.clinicUser.role} hasActiveTrial={session.clinic.hasActiveTrial} onProfileSaved={onClinicProfileSaved} />;
  if (area === "User management") return <UserManagementWorkspace role={session.clinicUser.role} currentUserId={session.clinicUser.clinicUserId} />;
  if (isFinanceArea(area)) return <FinanceWorkspace area={area} role={session.clinicUser.role} onOpenPatientDetail={onOpenPatientRecord} />;
  if (isClinicCareArea(area)) {
    return <ClinicCareWorkspace area={area} role={session.clinicUser.role} clinicName={session.clinic.displayName} requestedPatientId={route.params.patientId ?? null} onClosePatientRecord={onClosePatientRecord} onOpenPatientRecord={onOpenPatientRecord} onNavigate={onNavigate} />;
  }

  return <section className="clinicContent comingSoonContent">
    <header className="clinicHeader" data-clinic-page-header><div><h1>{area}</h1><p>This clinic area is being prepared.</p></div><span className="comingSoonBadge">Coming soon</span></header>
    <section className="comingSoonPanel"><span className="statusPill">Planned workspace</span><h2>{area} is coming soon.</h2><p>This area is included in the clinic navigation now. Its secure workflow, data model, and API will be added one milestone at a time.</p><dl className="clinicContext"><div><dt>Clinic</dt><dd>{session.clinic.displayName}</dd></div><div><dt>Default branch</dt><dd>{session.branches.find((branch) => branch.branchId === session.clinic.defaultBranchId)?.name ?? session.branches[0]?.name}</dd></div><div><dt>Timezone</dt><dd>{session.clinic.timezone}</dd></div></dl></section>
  </section>;
}
