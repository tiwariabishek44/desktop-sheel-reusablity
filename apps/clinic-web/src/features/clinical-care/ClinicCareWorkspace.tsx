"use client";

import { staffApi } from "@/features/staff/api";
import { treatmentProtocolsApi } from "@/features/treatment-protocols/api";
import { patientsApi } from "@/features/patients/api";
import { useServerPatientDirectory, type PatientDirectoryCriteria } from "@/features/patients/hooks/useServerPatientDirectory";
import { patientMediaApi } from "@/features/patients/media/api";
import { prescriptionsApi } from "@/features/patients/prescriptions/api";
import { patientNotesApi } from "@/features/patients/notes/api";
import { patientBillingApi } from "@/features/patients/billing/api";
import { workEntryApi } from "@/features/work-entry/api";
import { clinicalChartsApi } from "@/features/work-entry/charts/api";
import { followUpsApi } from "@/features/follow-ups/api";
import { appointmentsApi } from "@/features/appointments/api";
import { labsApi } from "@/features/labs/api";
import { suppliersApi } from "@/features/finance/suppliers/api";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { ClinicApiError } from "@/shared/api/httpClient";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { AllergySeverity, OdontogramMark, PatientCanalMeasurement, PatientCore, PatientDirectoryCounts, PatientFollowUp as WorkerPatientFollowUp, PatientIntakeInput, PatientLedger, PatientNote, PatientPrescription, PatientRegistrationContext, PatientSummary, PatientTimelineEvent, PatientTreatmentPlan, PeriodontalTooth } from "@/features/patients/types";
import type { ClinicRole, TreatmentProtocol as ClinicTreatmentProtocol } from "@/shell/session/types";
import type { StaffReference } from "@/features/staff/types";
import type { ClinicSupplier } from "@/features/finance/suppliers/types";
import type { ClinicLabOrder, LabOrderStatus as WorkerLabOrderStatus } from "@/features/labs/types";
import type { ClinicAppointment, ClinicAppointmentBucket, ClinicAppointmentSummary } from "@/features/appointments/types";
import CaseEntryView from "@/features/work-entry/components/CaseEntryView";
import { WorkEntryWorkspace } from "../work-entry/WorkEntryWorkspace";
import { PatientRecordView, PatientDrawer } from "@/features/patients";
import { AppointmentsView, type Appointment, type AppointmentStatus, type NewAppointment } from "@/features/appointments";
import { CalendarView } from "@/features/calendar";
import { FollowUpsView } from "@/features/follow-ups";
import { LabTrackerView } from "@/features/labs";
import { TreatmentProgressWorkspace } from "../treatment-progress/internal/TreatmentProgressWorkspace";
import { SnackbarProvider, useSnackbar } from "@/shared/ui/SnackbarProvider";
import { defaultProcedureCatalog, todayISO, type LabOrder, type LabSupplier, type PatientDetail, type StaffMember } from "@/features/patients/model/domain";
import { defaultFeeSchedule } from "@/features/work-entry/model/caseData";
import type { ToothPerioData, XrayImage } from "@/features/work-entry/model/chartData";
import type { CaseEntryData, TreatmentProtocol as CareTreatmentProtocol } from "@/features/work-entry/model/caseData";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";
import { registerPatientProfileUpdater } from "@/features/patients/patientProfileBridge";
import { useClinicRouteState } from "@/shell/routing/useClinicRouteState";
import { ClinicRoleProvider } from "@/shell/session/ClinicRoleContext";

export type ClinicCareArea = "New Patient" | "Work Entry" | "Patient Record" | "Appointments" | "Calendar" | "Follow-ups" | "Treatment Progress" | "Lab Tracker" | "Lab supplier record";
type Props = { area: ClinicCareArea; role: ClinicRole; clinicName: string; requestedPatientId: string | null; onOpenPatientRecord: (patientId: string) => void; onClosePatientRecord: () => void; onNavigate: (area: string) => void };

type NewPatientReferences = {
  status: "loading" | "ready" | "error";
  message: string | null;
  doctors: StaffMember[];
  labs: LabSupplier[];
  protocols: CareTreatmentProtocol[];
  registrationContext: PatientRegistrationContext | null;
};

const newPatientReferenceLoading: NewPatientReferences = {
  status: "loading",
  message: null,
  doctors: [],
  labs: [],
  protocols: [],
  registrationContext: null,
};

function legacyDoctor(staff: StaffReference): StaffMember {
  return {
    id: staff.staffId,
    name: staff.fullName,
    role: staff.jobTitle || "Dentist",
    type: "doctor",
    phone: "",
    email: "",
    salary: 0,
    joinedDate: "",
    payouts: [],
  };
}

function legacyLab(supplier: ClinicSupplier): LabSupplier {
  return {
    id: supplier.supplierId,
    name: supplier.name,
    contactPerson: supplier.contactPerson || "",
    phone: supplier.phone || "",
    email: supplier.email || "",
    address: supplier.address || "",
    active: supplier.active,
    openingBalance: supplier.openingBalanceAmount,
    openingAsOf: supplier.openingBalanceAsOf,
    currentDueAmount: supplier.currentDueAmount,
    isLab: true,
  };
}

const workerToLegacyStatus: Record<WorkerLabOrderStatus, LabOrder["status"]> = {
  pending_assignment: "Pending",
  sent: "Sent",
  received: "Received",
  fitted: "Fitted",
  cancelled: "Sent",
};
const legacyToWorkerStatus: Record<LabOrder["status"], WorkerLabOrderStatus> = {
  Pending: "pending_assignment",
  Sent: "sent",
  Received: "received",
  Fitted: "fitted",
};
function perioFromApi(teeth: PeriodontalTooth[]): Record<string, ToothPerioData> {
  return Object.fromEntries(teeth.map((tooth) => [tooth.toothCode, { tooth: tooth.toothCode, probingDepths: tooth.probingDepths, recession: tooth.recession, bop: tooth.bleedingOnProbing, mobility: tooth.mobilityGrade }]));
}

function perioForApi(teeth: Record<string, ToothPerioData>): PeriodontalTooth[] {
  return Object.values(teeth).map((tooth) => ({ toothCode: tooth.tooth, probingDepths: tooth.probingDepths, recession: tooth.recession, bleedingOnProbing: tooth.bop, mobilityGrade: tooth.mobility }));
}

function legacyLabOrder(order: ClinicLabOrder): LabOrder {
  return {
    id: order.labOrderId,
    patientId: order.patientId,
    patientName: order.patientName,
    procedure: order.labWorkName,
    tooth: order.toothScope || "",
    shade: order.shade || "",
    labId: order.supplierId ?? "",
    labName: order.labNameSnapshot ?? "",
    sentDate: order.sentOn || "",
    status: workerToLegacyStatus[order.status],
    notes: order.receptionNote || order.clinicalNote || undefined,
    caseId: order.chiefComplaintId,
    ...(order.status === "cancelled" ? { voidedAt: order.updatedAt, voidReason: order.receptionNote || "Cancelled" } : {}),
  };
}

function legacyAppointment(appointment: ClinicAppointment): Appointment {
  return {
    id: appointment.appointmentId,
    revision: appointment.rowVersion,
    patientName: appointment.patientName,
    patientPhone: appointment.contactPhone ?? "",
    // Appointments intentionally retain the doctor-name snapshot that was booked.
    doctorId: appointment.doctorStaffId ?? appointment.doctorName,
    doctorName: appointment.doctorName,
    date: appointment.appointmentDate,
    startMin: appointment.startMinute,
    durationMin: appointment.durationMinutes,
    reason: appointment.reason,
    status: appointment.status,
  };
}

function toCareProtocol(protocol: ClinicTreatmentProtocol): CareTreatmentProtocol {
  const toothScope = protocol.toothScope === "full_mouth" ? "full-mouth" : protocol.toothScope;
  return {
    id: protocol.protocolId,
    starterTemplateCode: protocol.starterTemplateCode,
    name: protocol.name,
    category: protocol.category,
    recordCanals: protocol.recordsCanalMeasurements,
    stages: protocol.stages
      .filter((stage) => stage.active)
      .sort((left, right) => left.stageOrder - right.stageOrder)
      .map((stage) => ({
        order: stage.stageOrder,
        label: stage.stageName,
        procedureCode: stage.protocolStageId,
        sourceProtocolStageId: stage.protocolStageId,
        toothScope,
        recallIntervalDays: 0,
        defaultCost: stage.price,
      })),
  };
}

function normalizeSeverity(value: string | undefined): AllergySeverity {
  const normalized = value?.trim().toLowerCase();
  return normalized === "mild" || normalized === "moderate" || normalized === "severe" ? normalized : "unknown";
}

function medicalSummary(entry: CaseEntryData): PatientIntakeInput["medicalProfile"] {
  const history = entry.medicalHistory;
  if (!history) return { conditionsSummary: null, currentMedicationsSummary: null, habitsSummary: null, medicalNotes: null, verifiedOn: null };
  const conditions = [
    history.conditions.diabetes ? "Diabetes" : "",
    history.conditions.cardiac ? "Cardiac condition" : "",
    history.conditions.hypertension ? "Hypertension" : "",
    history.conditions.pregnancy ? "Pregnancy" : "",
    history.conditions.bleeding ? "Bleeding disorder" : "",
    history.conditions.bloodThinners ? "On blood thinners" : "",
    ...(history.conditions.other ?? []),
  ].filter(Boolean).join(", ");
  const habits = [history.habits.smoking ? "Smoking" : "", history.habits.bruxism ? "Bruxism" : ""].filter(Boolean).join(", ");
  return {
    conditionsSummary: conditions || null,
    currentMedicationsSummary: history.medications.map((medication) => medication.name).filter(Boolean).join(", ") || null,
    habitsSummary: habits || null,
    medicalNotes: null,
    verifiedOn: entry.dateISO,
  };
}

function ageFromDateOfBirth(dateOfBirth: string | null): number {
  if (!dateOfBirth) return 0;
  const birth = new Date(`${dateOfBirth}T00:00:00.000Z`);
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  if (now.getUTCMonth() < birth.getUTCMonth() || (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate())) age -= 1;
  return Math.max(0, age);
}

function legacyPatient(core: PatientCore | PatientSummary): PatientDetail {
  const isCore = "allergies" in core;
  const safetyAlerts = isCore ? [
    ...core.allergies.filter((allergy) => allergy.status === "active").map((allergy) => `${allergy.allergen} allergy`),
    ...(core.medicalProfile.conditionsSummary ? [core.medicalProfile.conditionsSummary] : []),
  ] : [];
  return {
    id: core.patientId,
    patientNumber: core.patientNumber,
    createdAt: `${core.registeredOn}T00:00:00.000Z`,
    name: core.fullName,
    age: core.ageYears ?? ageFromDateOfBirth(core.dateOfBirth),
    sex: core.sex === "female" ? "F" : "M",
    language: isCore ? core.preferredLanguage ?? "" : "",
    alerts: safetyAlerts,
    balance: 0,
    planTitle: "",
    planDone: 0,
    planTotal: 0,
    teeth: [],
    visits: [],
    notes: "",
    phone: core.phone ?? undefined,
    address: isCore ? core.address ?? undefined : undefined,
    emergencyContact: isCore && (core.emergencyContactName || core.emergencyContactPhone) ? {
      name: core.emergencyContactName ?? "",
      relation: "",
      phone: core.emergencyContactPhone ?? "",
    } : undefined,
  };
}

function PatientRecordScreen({ clinicName, patients, doctors, labs, labOrders, patientDirectoryLoading, patientDirectoryError, patientDirectoryTotal, patientDirectoryCounts, patientDirectoryPageIndex, patientDirectoryPageSize, patientDirectoryKnownPageCount, patientDirectoryHasPrevious, patientDirectoryHasNext, onPatientDirectoryPage, onPatientDirectoryCriteriaChange, requestedPatientId, canViewBillingLedger, onOpenPatientRecord, onClosePatientRecord, onRefreshDirectory, renderNewPatientIntake, onUpdateOrderStatus, onAssignPendingLabOrder }: { clinicName: string; patients: PatientDetail[]; doctors: StaffMember[]; labs: LabSupplier[]; labOrders: LabOrder[]; patientDirectoryLoading: boolean; patientDirectoryError: string | null; patientDirectoryTotal: number; patientDirectoryCounts: PatientDirectoryCounts; patientDirectoryPageIndex: number; patientDirectoryPageSize: number; patientDirectoryKnownPageCount: number; patientDirectoryHasPrevious: boolean; patientDirectoryHasNext: boolean; onPatientDirectoryPage: (page: number) => void; onPatientDirectoryCriteriaChange: (criteria: PatientDirectoryCriteria) => void; requestedPatientId: string | null; canViewBillingLedger: boolean; onOpenPatientRecord: (patientId: string) => void; onClosePatientRecord: () => void; onRefreshDirectory: () => Promise<void>; renderNewPatientIntake: (onBack: () => void) => ReactNode; onUpdateOrderStatus: (id: string, status: LabOrder["status"]) => Promise<void>; onAssignPendingLabOrder: (id: string, input: Omit<import("@/features/labs/types").LabOrderAssignmentInput, "expectedRowVersion">) => Promise<void> }) {
  const selectedPatientId = requestedPatientId;
  const setSelectedPatientId = (patientId: string | null) => {
    if (patientId) onOpenPatientRecord(patientId);
    else onClosePatientRecord();
  };
  const [creatingPatient, setCreatingPatient] = useState(false);
  const [xrays, setXrays] = useState<XrayImage[]>([]);
  const [xraysLoading, setXraysLoading] = useState(false);
  const [xrayError, setXrayError] = useState<string | null>(null);
  const [patientLedger, setPatientLedger] = useState<PatientLedger | null>(null);
  const [ledgerMonth, setLedgerMonth] = useState("");
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [patientCore, setPatientCore] = useState<PatientCore | null>(null);
  const [patientCoreLoading, setPatientCoreLoading] = useState(false);
  const [patientCoreError, setPatientCoreError] = useState<string | null>(null);
  const [patientFollowUps, setPatientFollowUps] = useState<WorkerPatientFollowUp[]>([]);
  const [patientFollowUpsLoading, setPatientFollowUpsLoading] = useState(false);
  const [patientFollowUpsError, setPatientFollowUpsError] = useState<string | null>(null);
  const [patientTreatmentPlans, setPatientTreatmentPlans] = useState<PatientTreatmentPlan[]>([]);
  const [patientTreatmentPlansLoading, setPatientTreatmentPlansLoading] = useState(false);
  const [patientTreatmentPlansError, setPatientTreatmentPlansError] = useState<string | null>(null);
  const [patientOdontogram, setPatientOdontogram] = useState<OdontogramMark[]>([]);
  const [patientOdontogramLoading, setPatientOdontogramLoading] = useState(false);
  const [patientOdontogramError, setPatientOdontogramError] = useState<string | null>(null);
  const [patientPrescriptions, setPatientPrescriptions] = useState<PatientPrescription[]>([]);
  const [patientPrescriptionsLoading, setPatientPrescriptionsLoading] = useState(false);
  const [patientPrescriptionsError, setPatientPrescriptionsError] = useState<string | null>(null);
  const [patientNotes, setPatientNotes] = useState<PatientNote[]>([]);
  const [patientNotesLoading, setPatientNotesLoading] = useState(false);
  const [patientNotesError, setPatientNotesError] = useState<string | null>(null);
  const [patientTimeline, setPatientTimeline] = useState<PatientTimelineEvent[]>([]);
  const [patientTimelineLoading, setPatientTimelineLoading] = useState(false);
  const [patientTimelineError, setPatientTimelineError] = useState<string | null>(null);
  const [patientCanalMeasurements, setPatientCanalMeasurements] = useState<PatientCanalMeasurement[]>([]);
  const [patientCanalMeasurementsLoading, setPatientCanalMeasurementsLoading] = useState(false);
  const [patientCanalMeasurementsError, setPatientCanalMeasurementsError] = useState<string | null>(null);
  const [patientPerio, setPatientPerio] = useState<Record<string, ToothPerioData>>({});
  const [patientPerioDate, setPatientPerioDate] = useState<string | undefined>();
  const [patientPerioLoading, setPatientPerioLoading] = useState(false);
  useClinicPageLoading(
    "Patient Record",
    patientFollowUpsLoading
      || patientTreatmentPlansLoading
      || patientOdontogramLoading
      || patientPrescriptionsLoading
      || patientNotesLoading
      || patientTimelineLoading
      || patientCanalMeasurementsLoading
      || ledgerLoading
      || xraysLoading
      || patientCoreLoading
      || patientPerioLoading,
    selectedPatientId ? {
      title: "Opening patient record…",
      message: "Loading the patient profile, treatment history and clinical records.",
    } : undefined,
  );
  const directoryPatient = patients.find((item) => item.id === selectedPatientId) ?? null;
  const patient = patientCore?.patientId === selectedPatientId
    ? { ...legacyPatient(patientCore), balance: patientLedger?.summary.outstandingDue ?? 0 }
    : directoryPatient;

  const loadPatientXrays = useCallback(async (patientId: string) => {
    setXraysLoading(true);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing X-rays.");
      const media = await patientMediaApi.listPatientMedia(await user.getIdToken(), patientId);
      const patientName = patients.find((item) => item.id === patientId)?.name ?? "Patient";
      setXrays(media.map((asset) => ({
        id: asset.mediaAssetId,
        patientName,
        date: asset.capturedOn ?? asset.createdAt.slice(0, 10),
        recordedAt: asset.createdAt,
        type: asset.xrayType ?? "IOPA",
        tooth: asset.toothCode ?? undefined,
        note: asset.clinicalNote ?? undefined,
        isCloudflareImage: true,
        imageId: asset.mediaAssetId,
      })));
    } finally {
      setXraysLoading(false);
    }
  }, [patients]);

  useEffect(() => {
    if (!selectedPatientId) {
      setXrays([]);
      setXrayError(null);
      return;
    }
    setXrayError(null);
    void loadPatientXrays(selectedPatientId).catch((error) => {
      setXrays([]);
      setXrayError(error instanceof Error ? error.message : "Could not load private X-rays.");
    });
  }, [selectedPatientId, loadPatientXrays]);

  useEffect(() => {
    if (!selectedPatientId) { setPatientPerio({}); setPatientPerioDate(undefined); setPatientPerioLoading(false); return; }
    let active = true;
    setPatientPerioLoading(true);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing periodontal readings.");
      return clinicalChartsApi.patientPeriodontalChart(await user.getIdToken(), selectedPatientId);
    })().then((chart) => { if (active) { setPatientPerio(perioFromApi(chart.teeth)); setPatientPerioDate(chart.lastChartedOn ?? undefined); } }).catch(() => { if (active) { setPatientPerio({}); setPatientPerioDate(undefined); } }).finally(() => { if (active) setPatientPerioLoading(false); });
    return () => { active = false; };
  }, [selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) { setPatientCanalMeasurements([]); setPatientCanalMeasurementsError(null); return; }
    let active = true;
    setPatientCanalMeasurementsLoading(true);
    setPatientCanalMeasurementsError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing canal measurements.");
      return clinicalChartsApi.patientCanalMeasurements(await user.getIdToken(), selectedPatientId);
    })().then((sessions) => { if (active) setPatientCanalMeasurements(sessions); }).catch((error) => {
      if (active) { setPatientCanalMeasurements([]); setPatientCanalMeasurementsError(error instanceof Error ? error.message : "Could not load saved canal measurements."); }
    }).finally(() => { if (active) setPatientCanalMeasurementsLoading(false); });
    return () => { active = false; };
  }, [selectedPatientId]);

  const withdrawPatientXray = useCallback(async (mediaAssetId: string, reason: string) => {
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Your clinic session has ended. Sign in again before removing an X-ray.");
    await patientMediaApi.withdrawPatientMedia(await user.getIdToken(), mediaAssetId, reason);
    if (selectedPatientId) await loadPatientXrays(selectedPatientId);
  }, [loadPatientXrays, selectedPatientId]);

  const loadPatientLedger = useCallback(async (patientId: string, _month = "") => {
    void _month;
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing the billing ledger.");
    return patientBillingApi.patientLedger(await user.getIdToken(), patientId);
  }, []);

  useEffect(() => {
    if (!selectedPatientId || !canViewBillingLedger) {
      setPatientLedger(null);
      setLedgerError(null);
      setLedgerLoading(false);
      return;
    }
    let active = true;
    setLedgerLoading(true);
    setLedgerError(null);
    void loadPatientLedger(selectedPatientId).then((ledger) => {
      if (active) setPatientLedger(ledger);
    }).catch((error) => {
      if (active) {
        setPatientLedger(null);
        setLedgerError(error instanceof Error ? error.message : "Could not load the patient billing ledger.");
      }
    }).finally(() => {
      if (active) setLedgerLoading(false);
    });
    return () => { active = false; };
  }, [canViewBillingLedger, loadPatientLedger, selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setPatientCore(null);
      setPatientCoreError(null);
      setPatientCoreLoading(false);
      return;
    }
    let active = true;
    setPatientCoreLoading(true);
    setPatientCore(null);
    setPatientCoreError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing this patient record.");
      return patientsApi.patientCore(await user.getIdToken(), selectedPatientId);
    })().then((core) => {
      if (active) setPatientCore(core);
    }).catch((error) => {
      if (active) setPatientCoreError(error instanceof Error ? error.message : "Could not load the patient record.");
    }).finally(() => { if (active) setPatientCoreLoading(false); });
    return () => { active = false; };
  }, [selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setPatientTimeline([]);
      setPatientTimelineError(null);
      return;
    }
    let active = true;
    setPatientTimelineLoading(true);
    setPatientTimelineError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing the clinical timeline.");
      return patientsApi.patientTimeline(await user.getIdToken(), selectedPatientId);
    })().then((timeline) => {
      if (active) setPatientTimeline(timeline);
    }).catch((error) => {
      if (active) {
        setPatientTimeline([]);
        setPatientTimelineError(error instanceof Error ? error.message : "Could not load clinical timeline.");
      }
    }).finally(() => {
      if (active) setPatientTimelineLoading(false);
    });
    return () => { active = false; };
  }, [selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setPatientNotes([]);
      setPatientNotesError(null);
      return;
    }
    let active = true;
    setPatientNotesLoading(true);
    setPatientNotesError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing patient notes.");
      return patientNotesApi.patientNotes(await user.getIdToken(), selectedPatientId);
    })().then((notes) => {
      if (active) setPatientNotes(notes);
    }).catch((error) => {
      if (active) {
        setPatientNotes([]);
        setPatientNotesError(error instanceof Error ? error.message : "Could not load patient notes.");
      }
    }).finally(() => {
      if (active) setPatientNotesLoading(false);
    });
    return () => { active = false; };
  }, [selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setPatientTreatmentPlans([]);
      setPatientTreatmentPlansError(null);
      return;
    }
    let active = true;
    setPatientTreatmentPlansLoading(true);
    setPatientTreatmentPlansError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing treatment plans.");
      return patientsApi.patientTreatmentPlans(await user.getIdToken(), selectedPatientId);
    })().then((plans) => {
      if (active) setPatientTreatmentPlans(plans);
    }).catch((error) => {
      if (active) {
        setPatientTreatmentPlans([]);
        setPatientTreatmentPlansError(error instanceof Error ? error.message : "Could not load the patient treatment plans.");
      }
    }).finally(() => {
      if (active) setPatientTreatmentPlansLoading(false);
    });
    return () => { active = false; };
  }, [selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setPatientOdontogram([]);
      setPatientOdontogramError(null);
      return;
    }
    let active = true;
    setPatientOdontogramLoading(true);
    setPatientOdontogramError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing the odontogram.");
      return clinicalChartsApi.patientOdontogram(await user.getIdToken(), selectedPatientId);
    })().then((marks) => {
      if (active) setPatientOdontogram(marks);
    }).catch((error) => {
      if (active) {
        setPatientOdontogram([]);
        setPatientOdontogramError(error instanceof Error ? error.message : "Could not load the saved odontogram.");
      }
    }).finally(() => {
      if (active) setPatientOdontogramLoading(false);
    });
    return () => { active = false; };
  }, [selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setPatientPrescriptions([]);
      setPatientPrescriptionsError(null);
      return;
    }
    let active = true;
    setPatientPrescriptionsLoading(true);
    setPatientPrescriptionsError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing prescriptions.");
      return prescriptionsApi.patientPrescriptions(await user.getIdToken(), selectedPatientId);
    })().then((prescriptions) => {
      if (active) setPatientPrescriptions(prescriptions);
    }).catch((error) => {
      if (active) {
        setPatientPrescriptions([]);
        setPatientPrescriptionsError(error instanceof Error ? error.message : "Could not load patient prescriptions.");
      }
    }).finally(() => {
      if (active) setPatientPrescriptionsLoading(false);
    });
    return () => { active = false; };
  }, [selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId) {
      setPatientFollowUps([]);
      setPatientFollowUpsError(null);
      return;
    }
    let active = true;
    setPatientFollowUpsLoading(true);
    setPatientFollowUpsError(null);
    void (async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again before viewing follow-up history.");
      return followUpsApi.patientFollowUps(await user.getIdToken(), selectedPatientId);
    })().then((followUps) => {
      if (active) setPatientFollowUps(followUps);
    }).catch((error) => {
      if (active) {
        setPatientFollowUps([]);
        setPatientFollowUpsError(error instanceof Error ? error.message : "Could not load the patient follow-up history.");
      }
    }).finally(() => {
      if (active) setPatientFollowUpsLoading(false);
    });
    return () => { active = false; };
  }, [selectedPatientId]);

  const updatePatientProfile = async (_patientId: string, patch: Partial<PatientDetail>) => {
    const user = clinicAuth.currentUser;
    if (!user || !patientCore) throw new Error("The patient profile is no longer current. Reload it before saving.");
    const alerts = (patch.alerts ?? []).map((alert) => alert.trim()).filter(Boolean);
    const allergyNames = alerts.filter((alert) => /\s+allergy$/i.test(alert)).map((alert) => alert.replace(/\s+allergy$/i, "").trim());
    const medicalWarnings = alerts.filter((alert) => !/\s+allergy$/i.test(alert));
    const saved = await patientsApi.updatePatientProfile(await user.getIdToken(), patientCore.patientId, {
      expectedPatientRowVersion: patientCore.rowVersion,
      expectedMedicalProfileRowVersion: patientCore.medicalProfile.rowVersion,
      patient: {
        fullName: patch.name?.trim() || patientCore.fullName,
        preferredLanguage: patch.language?.trim() || null,
        // The legacy card only renders M/F. Preserve a previously recorded
        // inclusive value rather than rewriting it when another field changes.
        ageYears: patientCore.ageYears === null && patch.age === 0 ? null : patch.age ?? patientCore.ageYears,
        sex: patientCore.sex === "other" || patientCore.sex === "not_recorded"
          ? patientCore.sex
          : patch.sex === "F" ? "female" : "male",
        phone: patch.phone?.trim() || null,
        address: patch.address?.trim() || null,
        emergencyContactName: patch.emergencyContact?.name?.trim() || null,
        emergencyContactPhone: patch.emergencyContact?.phone?.trim() || null,
      },
      medicalProfile: {
        ...patientCore.medicalProfile,
        conditionsSummary: medicalWarnings.join(", ") || null,
        verifiedOn: patientCore.medicalProfile.verifiedOn ?? todayISO(),
      },
      allergies: allergyNames.map((allergen) => ({ allergen, reaction: null, severity: "unknown" as const, note: null, recordedOn: todayISO() })),
    });
    setPatientCore(saved);
  };
  registerPatientProfileUpdater(updatePatientProfile);

  if (creatingPatient) return <>{renderNewPatientIntake(() => setCreatingPatient(false))}</>;
  if (patient) return <PatientDrawer selectedPatient={patient} canViewBillingLedger={canViewBillingLedger} clinicName={clinicName} isClosing={false} onClose={() => setSelectedPatientId(null)} patientCases={[]} patientLabOrders={labOrders.filter((order) => order.patientId === patient.id)} labs={labs} onUpdateOrderStatus={onUpdateOrderStatus} onAssignPendingLabOrder={onAssignPendingLabOrder} patientXrays={xrays} xrayLoadError={xrayError} onMediaChanged={() => loadPatientXrays(patient.id)} onRemoveXray={withdrawPatientXray} currentPerio={patientPerio} lastPerioDate={patientPerioDate} onSavePerioChart={async (teeth) => { const user = clinicAuth.currentUser; if (!user || !selectedPatientId) throw new Error("Your clinic session has ended. Sign in again before saving periodontal readings."); const chart = await clinicalChartsApi.savePatientPeriodontalChart(await user.getIdToken(), selectedPatientId, { patientId: selectedPatientId, chiefComplaintId: null, recordedOn: todayISO(), teeth: perioForApi(teeth) }); setPatientPerio(perioFromApi(chart.teeth)); setPatientPerioDate(chart.lastChartedOn ?? undefined); }} onCreatePatientNote={async (body) => { const user = clinicAuth.currentUser; if (!user || !selectedPatientId) throw new Error("Your clinic session has ended. Sign in again before saving a patient note."); const note = await patientNotesApi.createPatientNote(await user.getIdToken(), { patientId: selectedPatientId, chiefComplaintId: null, noteType: "general", noteDate: todayISO(), body }); setPatientNotes((current) => [note, ...current]); return note; }} onWithdrawPatientNote={async (patientNoteId, reason) => { const user = clinicAuth.currentUser; if (!user) throw new Error("Your clinic session has ended. Sign in again before withdrawing a patient note."); const note = await patientNotesApi.withdrawPatientNote(await user.getIdToken(), patientNoteId, reason); setPatientNotes((current) => current.map((entry) => entry.patientNoteId === note.patientNoteId ? note : entry)); return note; }} onWithdrawPrescription={async (prescription, reason) => { const user = clinicAuth.currentUser; if (!user) throw new Error("Your clinic session has ended. Sign in again before withdrawing a prescription."); const saved = await prescriptionsApi.withdrawPatientPrescription(await user.getIdToken(), prescription.prescriptionId, { reason, expectedRowVersion: prescription.rowVersion }); setPatientPrescriptions((items) => items.map((item) => item.prescriptionId === saved.prescriptionId ? saved : item)); }} onCorrectPrescription={async (prescription, items, reason) => { const user = clinicAuth.currentUser; if (!user) throw new Error("Your clinic session has ended. Sign in again before correcting a prescription."); const saved = await prescriptionsApi.correctPatientPrescription(await user.getIdToken(), prescription.prescriptionId, { patientId: prescription.patientId, chiefComplaintId: prescription.chiefComplaintId, prescribedOn: todayISO(), note: prescription.note, items, reason, expectedRowVersion: prescription.rowVersion }); setPatientPrescriptions((current) => [saved, ...current.map((item) => item.prescriptionId === prescription.prescriptionId ? { ...item, status: "withdrawn" as const, withdrawnAt: saved.createdAt, withdrawalReason: reason, rowVersion: item.rowVersion + 1 } : item)]); }} onCorrectLedgerEntry={async (entry, amount, reason) => { const user = clinicAuth.currentUser; if (!user || !selectedPatientId) throw new Error("Your clinic session has ended. Sign in again before correcting the ledger."); await patientBillingApi.correctPatientLedgerEntry(await user.getIdToken(), entry.patientLedgerEntryId, { reason, ...(entry.entryType === "payment" ? { newAmount: amount } : { amount }), entryDate: todayISO(), expectedRowVersion: entry.rowVersion }); setPatientLedger(await loadPatientLedger(selectedPatientId, ledgerMonth)); }} onReverseLedgerEntry={async (entry, reason) => { const user = clinicAuth.currentUser; if (!user || !selectedPatientId) throw new Error("Your clinic session has ended. Sign in again before reversing the ledger entry."); await patientBillingApi.reversePatientLedgerEntry(await user.getIdToken(), entry.patientLedgerEntryId, { reason, entryDate: todayISO(), expectedRowVersion: entry.rowVersion }); setPatientLedger(await loadPatientLedger(selectedPatientId, ledgerMonth)); }} followUpList={[]} doctorsList={doctors.map((doctor) => doctor.name)} procedureCatalog={defaultProcedureCatalog} patientCanalMeasurements={patientCanalMeasurements} patientCanalMeasurementsLoading={patientCanalMeasurementsLoading} patientCanalMeasurementsError={patientCanalMeasurementsError} patientLedger={patientLedger} ledgerLoading={ledgerLoading} ledgerError={ledgerError} ledgerMonth={ledgerMonth} onLedgerMonthChange={setLedgerMonth} patientCoreError={patientCoreError} patientFollowUps={patientFollowUps} patientFollowUpsLoading={patientFollowUpsLoading} patientFollowUpsError={patientFollowUpsError} onCreatePatientFollowUp={async (input) => { const user = clinicAuth.currentUser; if (!user || !selectedPatientId) throw new Error("Your clinic session has ended. Sign in again before scheduling a follow-up."); const followUp = await followUpsApi.createFollowUp(await user.getIdToken(), { patientId: selectedPatientId, ...input }); setPatientFollowUps((current) => [followUp, ...current]); return followUp; }} patientTreatmentPlans={patientTreatmentPlans} patientTreatmentPlansLoading={patientTreatmentPlansLoading} patientTreatmentPlansError={patientTreatmentPlansError} onUpdateCaseStatus={async (caseId, input) => { const user = clinicAuth.currentUser; if (!user) throw new Error("Your clinic session has ended. Sign in again before changing a case status."); const saved = await workEntryApi.updateCaseStatus(await user.getIdToken(), caseId, input); setPatientTreatmentPlans((current) => current.map((plan) => plan.chiefComplaintId === caseId ? { ...plan, status: saved.status, rowVersion: saved.rowVersion, outcomeNote: saved.outcomeNote, closedOn: saved.closedOn } : plan)); }} patientOdontogram={patientOdontogram} patientOdontogramLoading={patientOdontogramLoading} patientOdontogramError={patientOdontogramError} patientPrescriptions={patientPrescriptions} patientPrescriptionsLoading={patientPrescriptionsLoading} patientPrescriptionsError={patientPrescriptionsError} patientNotes={patientNotes} patientNotesLoading={patientNotesLoading} patientNotesError={patientNotesError} patientTimeline={patientTimeline} patientTimelineLoading={patientTimelineLoading} patientTimelineError={patientTimelineError} />;
  return <PatientRecordView patients={patients} loading={patientDirectoryLoading} loadError={patientDirectoryError} total={patientDirectoryTotal} counts={patientDirectoryCounts} pageIndex={patientDirectoryPageIndex} pageSize={patientDirectoryPageSize} knownPageCount={patientDirectoryKnownPageCount} hasPrevious={patientDirectoryHasPrevious} hasNext={patientDirectoryHasNext} onPageChange={onPatientDirectoryPage} onCriteriaChange={onPatientDirectoryCriteriaChange} onOpenPatientDetail={setSelectedPatientId} onAddPatient={() => setCreatingPatient(true)} onRefresh={onRefreshDirectory} />;
}

function ClinicCareViews({ area, role, clinicName, requestedPatientId, onOpenPatientRecord, onClosePatientRecord, onNavigate }: Props) {
  const { showError, showToast } = useSnackbar();
  const { route, patch } = useClinicRouteState();
  const [authUser, setAuthUser] = useState<User | null>(clinicAuth.currentUser);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [appointmentSummary, setAppointmentSummary] = useState<ClinicAppointmentSummary>({ todayBooked: 0, thisWeekBooked: 0, upcomingBooked: 0, cancelled: 0 });
  const appointmentDate = route.params.date ?? todayISO();
  const [appointmentLoadingDates, setAppointmentLoadingDates] = useState<Set<string>>(() => new Set());
  const [appointmentSummaryLoading, setAppointmentSummaryLoading] = useState(false);
  const [labs, setLabs] = useState<LabSupplier[]>([]);
  const [supplierRows, setSupplierRows] = useState<ClinicSupplier[]>([]);
  const [labOrderRows, setLabOrderRows] = useState<ClinicLabOrder[]>([]);
  const [labOrdersLoading, setLabOrdersLoading] = useState(true);
  const [labOrdersRefreshing, setLabOrdersRefreshing] = useState(false);
  const [labOrderError, setLabOrderError] = useState<string | null>(null);
  const labOrdersLoaded = useRef(false);
  const labOrderRequestVersion = useRef(0);
  const patientDirectory = useServerPatientDirectory(authUser);
  const patients = useMemo(() => patientDirectory.patients.map(legacyPatient), [patientDirectory.patients]);
  const [newPatientReferences, setNewPatientReferences] = useState<NewPatientReferences>(newPatientReferenceLoading);
  const shellPageLoading = area === "New Patient"
    ? newPatientReferences.status === "loading"
    : area === "Lab Tracker" || area === "Lab supplier record"
      ? newPatientReferences.status === "loading" || labOrdersLoading
      : false;
  useClinicPageLoading(area, shellPageLoading);
  const clinic = useMemo(() => ({ id: "ui-clinic", name: clinicName, address: "", phone: "", adminEmail: "", active: true, createdAt: "2026-01-01" }), [clinicName]);

  const reloadLabOrders = useCallback(async (user: User | null = clinicAuth.currentUser) => {
    if (!user) throw new Error("Your clinic session has ended. Sign in again before refreshing Lab Tracker.");
    const requestVersion = ++labOrderRequestVersion.current;
    if (labOrdersLoaded.current) setLabOrdersRefreshing(true);
    else setLabOrdersLoading(true);
    try {
      const orders = await labsApi.listLabOrders(await user.getIdToken());
      if (requestVersion !== labOrderRequestVersion.current) return;
      setLabOrderRows(orders);
      setLabOrderError(null);
      labOrdersLoaded.current = true;
    } catch (cause) {
      if (requestVersion !== labOrderRequestVersion.current) return;
      const message = cause instanceof ClinicApiError ? cause.message : "The lab tracker data could not be loaded. Try Refresh again.";
      setLabOrderError(message);
      throw new Error(message);
    } finally {
      if (requestVersion === labOrderRequestVersion.current) {
        setLabOrdersLoading(false);
        setLabOrdersRefreshing(false);
      }
    }
  }, []);

  const labRefreshRegistration = useMemo(() => area === "Lab Tracker" && !labOrdersLoading ? {
    key: "lab-tracker",
    label: area,
    refresh: () => reloadLabOrders(),
    successMessage: `${area} is up to date.`,
    busy: labOrdersRefreshing,
    placement: "page-action" as const,
  } : null, [area, labOrdersLoading, labOrdersRefreshing, reloadLabOrders]);
  useClinicPageRefresh(labRefreshRegistration);

  const loadAppointmentDate = useCallback(async (iso: string, user: User | null = clinicAuth.currentUser) => {
    if (!user) {
      showError("Sign in again to load the appointment book.");
      return;
    }
    setAppointmentLoadingDates((current) => new Set(current).add(iso));
    try {
      const rows = await appointmentsApi.listAppointments(await user.getIdToken(), iso);
      setAppointments((current) => [
        ...current.filter((appointment) => appointment.date !== iso),
        ...rows.map(legacyAppointment),
      ]);
    } catch (cause) {
      showError(cause instanceof ClinicApiError ? cause.message : "The appointment book could not be loaded.");
    } finally {
      setAppointmentLoadingDates((current) => {
        const next = new Set(current);
        next.delete(iso);
        return next;
      });
    }
  }, [showError]);

  const loadAppointmentSummary = useCallback(async (user: User | null = clinicAuth.currentUser) => {
    if (!user) return;
    try {
      setAppointmentSummary(await appointmentsApi.getSummary(await user.getIdToken(), todayISO()));
    } catch (cause) {
      showError(cause instanceof ClinicApiError ? cause.message : "The appointment summary could not be loaded.");
    }
  }, [showError]);

  const loadAppointmentSummaryBucket = useCallback(async (bucket: ClinicAppointmentBucket, user: User | null = clinicAuth.currentUser) => {
    if (!user) throw new Error("Sign in again to load the appointment worklist.");
    setAppointmentSummaryLoading(true);
    try {
      const rows = await appointmentsApi.listAppointmentsByBucket(await user.getIdToken(), bucket, todayISO());
      const appointmentsForBucket = rows.map(legacyAppointment);
      setAppointments((current) => {
        const replacementIds = new Set(rows.map((appointment) => appointment.appointmentId));
        return [...current.filter((appointment) => !replacementIds.has(appointment.id)), ...appointmentsForBucket];
      });
      return appointmentsForBucket;
    } catch (cause) {
      const message = cause instanceof ClinicApiError ? cause.message : "The appointment worklist could not be loaded.";
      showError(message);
      throw new Error(message);
    } finally {
      setAppointmentSummaryLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    if (area === "Appointments" && authUser) void loadAppointmentSummary(authUser);
  }, [area, authUser, loadAppointmentSummary]);

  useEffect(() => {
    let active = true;
    const loadReferences = async (user: User) => {
      try {
        const idToken = await user.getIdToken();
        const [staff, suppliers, labSuppliers, protocols, registrationContext] = await Promise.all([
          staffApi.listStaffReferences(idToken),
          role === "admin" ? suppliersApi.listSuppliers(idToken) : Promise.resolve([] as ClinicSupplier[]),
          suppliersApi.listSuppliers(idToken, "lab"),
          role === "reception" ? Promise.resolve([] as ClinicTreatmentProtocol[]) : treatmentProtocolsApi.treatmentProtocols(idToken),
          patientsApi.patientRegistrationContext(idToken),
        ]);
        const mappedProtocols = protocols.filter((protocol) => protocol.active && protocol.stages.some((stage) => stage.active)).map(toCareProtocol);
        if (!active) return;
        setNewPatientReferences({
          status: "ready",
          message: null,
          doctors: staff.filter((member) => member.staffType === "doctor" && member.status === "active").map(legacyDoctor),
          labs: labSuppliers.filter((supplier) => supplier.active).map(legacyLab),
          protocols: mappedProtocols,
          registrationContext,
        });
        setSupplierRows(role === "admin" ? suppliers : labSuppliers);
        setLabs(labSuppliers.map(legacyLab));
      } catch (cause) {
        if (!active) return;
        setNewPatientReferences({
          ...newPatientReferenceLoading,
          status: "error",
          message: cause instanceof ClinicApiError ? cause.message : "The clinic references could not be loaded. Refresh the page and try again.",
        });
        if (active) setLabOrdersLoading(false);
      }
    };
    const unsubscribe = onAuthStateChanged(clinicAuth, (user) => {
      setAuthUser(user);
      if (!user) {
        labOrderRequestVersion.current += 1;
        labOrdersLoaded.current = false;
        setLabOrderRows([]);
        setNewPatientReferences({ ...newPatientReferenceLoading, status: "error", message: "Sign in again to load doctors, labs, and treatment protocols." });
        setLabOrdersLoading(false);
        return;
      }
      void loadReferences(user);
      void reloadLabOrders(user).catch(() => undefined);
    });
    return () => { active = false; labOrderRequestVersion.current += 1; unsubscribe(); };
  }, [reloadLabOrders, role]);
  const previousArea = useRef(area);
  useEffect(() => {
    const previous = previousArea.current;
    previousArea.current = area;
    if (area === "Lab Tracker" && previous !== area && labOrdersLoaded.current) {
      void reloadLabOrders().catch(() => undefined);
    }
  }, [area, reloadLabOrders]);
  useEffect(() => {
    if (area === "Appointments" && authUser) void loadAppointmentDate(appointmentDate, authUser);
  }, [area, appointmentDate, authUser, loadAppointmentDate]);
  const labOrders = useMemo(() => labOrderRows.map(legacyLabOrder), [labOrderRows]);
  const appointmentStaff = useMemo(
    () => newPatientReferences.doctors.map((doctor) => ({ ...doctor, id: doctor.name })),
    [newPatientReferences.doctors],
  );
  const updateLabOrderStatus = async (id: string, status: LabOrder["status"]) => {
    const current = labOrderRows.find((order) => order.labOrderId === id);
    const user = clinicAuth.currentUser;
    if (!current || !user) throw new Error("Lab order session expired. Sign in again and reload the tracker.");

    const optimistic = status === "Pending"
      ? { ...current, supplierId: null, labNameSnapshot: null, sentOn: null, receivedOn: null, fittedOn: null, status: "pending_assignment" as const }
      : { ...current, status: legacyToWorkerStatus[status] };
    setLabOrderRows((rows) => rows.map((order) => order.labOrderId === id ? optimistic : order));
    try {
      const saved = await labsApi.updateLabOrder(await user.getIdToken(), id, {
        status: legacyToWorkerStatus[status],
        ...(status === "Pending" ? { clearAssignment: true } : {}),
        expectedRowVersion: current.rowVersion,
      });
      setLabOrderRows((rows) => rows.map((order) => order.labOrderId === id ? saved : order));
    } catch (cause) {
      setLabOrderRows((rows) => rows.map((order) => order.labOrderId === id ? current : order));
      throw cause instanceof Error ? cause : new Error("Could not update the lab order.");
    }
  };
  const assignPendingLabOrder = async (id: string, input: Omit<import("@/features/labs/types").LabOrderAssignmentInput, "expectedRowVersion">) => {
    const current = labOrderRows.find((order) => order.labOrderId === id);
    const user = clinicAuth.currentUser;
    if (!user || !current || current.status !== "pending_assignment") throw new Error("This lab request changed. Reload it before assigning a supplier.");
    const saved = await labsApi.assignLabOrder(await user.getIdToken(), id, { ...input, expectedRowVersion: current.rowVersion });
    setLabOrderRows((rows) => rows.map((order) => order.labOrderId === id ? saved : order));
  };
  if (area === "Treatment Progress") return <TreatmentProgressWorkspace onOpenPatient={onOpenPatientRecord} />;
  if (area === "New Patient" && newPatientReferences.status !== "ready") return (
    <div className="legacyPageContent" role="status" style={{ paddingTop: 24 }}>
      <h1 style={{ margin: 0, fontSize: "var(--fs-20)" }}>New Patient Registration</h1>
      <p style={{ marginTop: 10, color: "#64748b" }}>{newPatientReferences.status === "loading" ? "Loading active doctors, labs, and treatment protocols…" : newPatientReferences.message}</p>
    </div>
  );
  const renderNewPatientEntry = (onExit?: () => void) => <CaseEntryView patients={patients} doctorsList={newPatientReferences.doctors.map((doctor) => doctor.name)} labs={newPatientReferences.labs} clinic={clinic} feeSchedule={defaultFeeSchedule} protocols={newPatientReferences.protocols} cases={{}} canCollectPayment={false} onExit={onExit} hideStepTabs={Boolean(onExit)} nextPatientNumber={newPatientReferences.registrationContext?.nextPatientNumber ?? null} successTitle={onExit ? "Patient record saved successfully" : "Patient visit saved"} successBody={onExit ? "The patient record and safety profile have been saved." : "The patient, safety profile, pending plan, completed clinical work, and follow-up selected in this visit have been recorded."} onCreateCase={async (entry) => {
    const newPatient = entry.newPatient;
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Sign in again before registering a patient.");
    try {
      const idToken = await user.getIdToken();
      const complaintPlan = entry.planSelections.length ? { chiefComplaint: entry.chiefComplaint, openedOn: entry.dateISO, plans: entry.planSelections } : undefined;
      let patientId = entry.patientId;
      let chiefComplaintId: string | undefined;
      if (entry.isNewPatient) {
        if (!newPatient) throw new Error("Complete the patient details before saving.");
        const patient = await patientsApi.createPatientIntake(idToken, {
          fullName: entry.patientName,
          dateOfBirth: newPatient.dateOfBirth,
          ageYears: newPatient.ageYears,
          sex: newPatient.sex,
          phone: newPatient.phone || null,
          address: newPatient.address || null,
          emergencyContactName: newPatient.emergencyContact?.name || null,
          emergencyContactPhone: newPatient.emergencyContact?.phone || null,
          registeredOn: entry.dateISO,
          medicalProfile: medicalSummary(entry),
          allergies: (entry.medicalHistory?.allergies ?? []).map((allergy) => ({
            allergen: allergy.substance,
            reaction: null,
            severity: normalizeSeverity(allergy.severity),
            note: null,
            recordedOn: entry.dateISO,
          })),
          complaintPlan,
        }, `${entry.commandId}:intake`);
        patientId = patient.patientId;
        chiefComplaintId = patient.chiefComplaintId;
        void patientDirectory.reload();
        void patientsApi.patientRegistrationContext(idToken).then((registrationContext) => {
          setNewPatientReferences((current) => ({ ...current, registrationContext }));
        }).catch(() => undefined);
        if (!complaintPlan) return;
      } else if (entry.patientId) {
        if (!complaintPlan) throw new Error("Choose a treatment plan before opening work for an existing patient.");
        const complaint = await patientsApi.createPatientComplaintPlan(idToken, entry.patientId, complaintPlan, `${entry.commandId}:plan`);
        chiefComplaintId = complaint.chiefComplaintId;
      } else {
        throw new Error("Choose a patient before creating a treatment plan.");
      }
      if (!patientId || !chiefComplaintId) throw new Error("The treatment plan was saved without a complaint reference. Refresh and try again before sending lab work.");
      const completedStages = entry.stages
        .filter((stage) => stage.doneToday && stage.sourceProtocolId && stage.sourceProtocolStageId)
        .map((stage) => {
          const plan = entry.planSelections.find((candidate) =>
            candidate.sourceProtocolId === stage.sourceProtocolId
            && candidate.stages.some((candidateStage) => candidateStage.sourceProtocolStageId === stage.sourceProtocolStageId)
            && (candidate.toothCode ?? candidate.treatmentArea) === stage.tooth,
          );
          if (!plan) throw new Error(`The completed stage “${stage.label}” no longer matches its saved treatment plan. Refresh and try again.`);
          return {
            sourceProtocolId: stage.sourceProtocolId as string,
            sourceProtocolStageId: stage.sourceProtocolStageId as string,
            toothCode: plan.toothCode,
            treatmentArea: plan.treatmentArea,
          };
        }, `${entry.commandId}:clinical-work`);
      const doctorStaffIds = (entry.doctors ?? []).flatMap((name) => {
        const doctor = newPatientReferences.doctors.find((candidate) => candidate.name === name);
        return doctor ? [doctor.id] : [];
      });
      if (completedStages.length) {
        await workEntryApi.finaliseClinicalWork(idToken, {
          patientId,
          chiefComplaintId,
          completedOn: entry.dateISO,
          completedStages,
          doctorStaffIds,
        }, `${entry.commandId}:payment`);
      }
      if (entry.followUp) {
        await followUpsApi.createFollowUp(idToken, {
          patientId,
          chiefComplaintId,
          dueOn: entry.followUp.dateISO,
          dueTime: entry.followUp.time ?? null,
          reason: entry.followUp.reason,
          requestedByStaffId: doctorStaffIds[0] ?? null,
        });
      }
      const createdLabOrders = await Promise.all((entry.labOrders ?? []).map((order, index) => order.labId
        ? labsApi.createLabOrder(idToken, {
          patientId,
          chiefComplaintId: chiefComplaintId as string,
          supplierId: order.labId,
          labWorkName: order.procedure,
          toothScope: order.tooth || null,
          shade: order.shade || null,
          requestedOn: entry.dateISO,
          sentOn: entry.dateISO,
          status: "sent",
          note: order.notes || null,
        }, `${entry.commandId}:lab:${index}`)
        : labsApi.createLabRequest(idToken, {
          patientId,
          chiefComplaintId: chiefComplaintId as string,
          labWorkName: order.procedure,
          toothScope: order.tooth || null,
          shade: order.shade || null,
          clinicalNote: order.notes || null,
        }, `${entry.commandId}:lab:${index}`)));
      if (createdLabOrders.length) setLabOrderRows((current) => [...createdLabOrders, ...current]);
    } catch (cause) {
      // Preserve the typed Worker error for the focused intake screen. In
      // particular, it needs the 409 code to rotate an accidentally stale
      // idempotency key and retry once without risking a duplicate record.
      if (cause instanceof ClinicApiError) throw cause;
      throw new Error("The patient could not be registered. Please try again.");
    }
  }} onFinish={onExit ?? (() => onNavigate("Follow-ups"))} />;
  if (area === "New Patient") return renderNewPatientEntry();
  if (area === "Work Entry") return <WorkEntryWorkspace canCollectPayment={false} canChooseLabSupplier={role === "admin"} onLabOrdersChanged={reloadLabOrders} />;
  if (area === "Patient Record") return <PatientRecordScreen clinicName={clinicName} patients={patients} doctors={newPatientReferences.doctors} labs={labs} labOrders={labOrders} patientDirectoryLoading={patientDirectory.loading} patientDirectoryError={patientDirectory.error} patientDirectoryTotal={patientDirectory.total} patientDirectoryCounts={patientDirectory.counts} patientDirectoryPageIndex={patientDirectory.pageIndex} patientDirectoryPageSize={patientDirectory.pageSize} patientDirectoryKnownPageCount={patientDirectory.knownPageCount} patientDirectoryHasPrevious={patientDirectory.hasPrevious} patientDirectoryHasNext={patientDirectory.hasNext} onPatientDirectoryPage={patientDirectory.goToPage} onPatientDirectoryCriteriaChange={patientDirectory.setCriteria} requestedPatientId={requestedPatientId} canViewBillingLedger={role !== "doctor"} onOpenPatientRecord={onOpenPatientRecord} onClosePatientRecord={onClosePatientRecord} onRefreshDirectory={patientDirectory.reload} renderNewPatientIntake={renderNewPatientEntry} onUpdateOrderStatus={updateLabOrderStatus} onAssignPendingLabOrder={assignPendingLabOrder} />;
  if (area === "Appointments") return <AppointmentsView
    appointments={appointments}
    summary={appointmentSummary}
    loading={appointmentLoadingDates.size > 0}
    staff={appointmentStaff}
    procedureCatalog={defaultProcedureCatalog}
    clinicName={clinicName}
    date={appointmentDate}
    onDateChange={(date) => patch({ date })}
    onRefresh={async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again to refresh appointments.");
      await Promise.all([loadAppointmentDate(appointmentDate, user), loadAppointmentSummary(user)]);
    }}
    onSelectSummary={loadAppointmentSummaryBucket}
    summaryLoading={appointmentSummaryLoading}
    onBook={async (booking: NewAppointment) => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again before booking an appointment.");
      try {
        const saved = await appointmentsApi.createAppointment(await user.getIdToken(), {
          patientName: booking.patientName,
          contactPhone: booking.patientPhone || null,
          doctorName: booking.doctorName,
          doctorStaffId: booking.doctorId,
          appointmentDate: booking.date,
          startMinute: booking.startMin,
          durationMinutes: booking.durationMin,
          reason: booking.reason,
        });
        setAppointments((current) => [...current.filter((appointment) => appointment.id !== saved.appointmentId), legacyAppointment(saved)]);
        void loadAppointmentSummary(user);
      } catch (cause) {
        if (cause instanceof ClinicApiError && cause.status === 409) await loadAppointmentDate(booking.date, user);
        throw new Error(cause instanceof ClinicApiError ? cause.message : "The appointment could not be booked.");
      }
    }}
    onReschedule={async (id, appointmentPatch) => {
      const user = clinicAuth.currentUser;
      const current = appointments.find((appointment) => appointment.id === id);
      if (!user || !current) throw new Error("The appointment changed. Reload the day book and try again.");
      const next = { ...current, ...appointmentPatch };
      try {
        const saved = await appointmentsApi.updateAppointment(await user.getIdToken(), id, {
          patientName: next.patientName,
          contactPhone: next.patientPhone || null,
          doctorName: next.doctorName,
          doctorStaffId: next.doctorId,
          appointmentDate: next.date,
          startMinute: next.startMin,
          durationMinutes: next.durationMin,
          reason: next.reason,
          expectedRowVersion: current.revision,
        });
        setAppointments((rows) => [...rows.filter((appointment) => appointment.id !== id), legacyAppointment(saved)]);
        void loadAppointmentSummary(user);
        if (current.date !== saved.appointmentDate) await loadAppointmentDate(current.date, user);
      } catch (cause) {
        if (cause instanceof ClinicApiError && cause.status === 409) await Promise.all([
          loadAppointmentDate(current.date, user),
          next.date === current.date ? Promise.resolve() : loadAppointmentDate(next.date, user),
        ]);
        throw new Error(cause instanceof ClinicApiError ? cause.message : "The appointment could not be moved.");
      }
    }}
    onSetStatus={async (id, status: AppointmentStatus) => {
      const user = clinicAuth.currentUser;
      const current = appointments.find((appointment) => appointment.id === id);
      if (!user || !current) {
        showError("The appointment changed. Reload the day book and try again.");
        return;
      }
      // Status ticks are a lightweight row update. Keep the appointment book on screen and
      // immediately show the requested state while the Worker confirms it.
      setAppointments((rows) => rows.map((appointment) => appointment.id === id ? { ...appointment, status } : appointment));
      try {
        const saved = await appointmentsApi.setAppointmentStatus(await user.getIdToken(), id, status, current.revision);
        setAppointments((rows) => rows.map((appointment) => appointment.id === id ? legacyAppointment(saved) : appointment));
        void loadAppointmentSummary(user);
        showToast(status === "booked" ? "Appointment reopened." : `Appointment marked as ${status.replace("_", "-")}.`);
      } catch (cause) {
        setAppointments((rows) => rows.map((appointment) => appointment.id === id ? current : appointment));
        showError(cause instanceof ClinicApiError ? cause.message : "The appointment status could not be updated.");
      }
    }}
  />;
  if (area === "Calendar") return <CalendarView />;
  if (area === "Follow-ups") {
    const followUpToken = async () => {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Clinic session expired. Sign in again and retry.");
      return user.getIdToken();
    };
    return (
      <FollowUpsView
        doctors={newPatientReferences.doctors.map((doctor) => ({ staffId: doctor.id, fullName: doctor.name }))}
        onCreate={async (input) => {
          await followUpsApi.createFollowUp(await followUpToken(), input);
        }}
        onSearchPatients={async (query) => {
          const result = await patientsApi.searchPatients(await followUpToken(), { query, limit: 8, cohort: "all" });
          return result.patients;
        }}
        onReschedule={async (followUpId, expectedRowVersion, dueOn, dueTime, reason) => {
          const saved = await followUpsApi.rescheduleFollowUp(await followUpToken(), followUpId, { dueOn, dueTime: dueTime ?? null, reason, expectedRowVersion });
          return { rowVersion: saved.rowVersion };
        }}
        onToggle={async (followUpId, expectedRowVersion, field, checked) => { await followUpsApi.toggleFollowUp(await followUpToken(), followUpId, { field, checked, expectedRowVersion }); }}
      />
    );
  }
  const updateLabOrder = async (id: string, patch: Partial<Omit<LabOrder, "id">>) => {
    const current = labOrderRows.find((order) => order.labOrderId === id);
    const user = clinicAuth.currentUser;
    if (!current || !user) throw new Error("Lab order session expired. Sign in again and reload the tracker.");
    const input: import("@/features/labs/types").LabOrderUpdateInput = { expectedRowVersion: current.rowVersion };
    if (patch.notes !== undefined) input.receptionNote = patch.notes || null;
    const saved = await labsApi.updateLabOrder(await user.getIdToken(), id, input);
    setLabOrderRows((rows) => rows.map((order) => order.labOrderId === id ? saved : order));
  };
  const addLab = async (lab: Omit<LabSupplier, "id" | "isLab">) => {
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Sign in again before adding a lab supplier.");
    const created = await suppliersApi.createSupplier(await user.getIdToken(), {
      name: lab.name, supplierType: "lab", contactPerson: lab.contactPerson || null, phone: lab.phone || null,
      email: lab.email || null, address: lab.address || null, openingBalanceAmount: lab.openingBalance || 0,
      openingBalanceAsOf: lab.openingAsOf || todayISO(), active: lab.active,
    });
    setSupplierRows((rows) => [...rows, created]);
    const labSuppliers = await suppliersApi.listSuppliers(await user.getIdToken(), "lab");
    setLabs(labSuppliers.map(legacyLab));
  };
  const updateLab = async (id: string, patch: Partial<Omit<LabSupplier, "id">>) => {
    const user = clinicAuth.currentUser;
    const current = supplierRows.find((supplier) => supplier.supplierId === id);
    if (!user || !current) throw new Error("Lab supplier changed. Reload the supplier list and try again.");
    const updated = await suppliersApi.updateSupplier(await user.getIdToken(), id, {
      name: patch.name ?? current.name,
      supplierType: current.supplierType === "goods" ? "lab" : current.supplierType,
      contactPerson: patch.contactPerson === undefined ? current.contactPerson : patch.contactPerson || null,
      phone: patch.phone === undefined ? current.phone : patch.phone || null,
      email: patch.email === undefined ? current.email : patch.email || null,
      address: patch.address === undefined ? current.address : patch.address || null,
      openingBalanceAmount: patch.openingBalance === undefined ? current.openingBalanceAmount : patch.openingBalance,
      openingBalanceAsOf: patch.openingAsOf ?? current.openingBalanceAsOf,
      active: patch.active === undefined ? current.active : patch.active,
      expectedRowVersion: current.rowVersion,
    });
    setSupplierRows((rows) => rows.map((supplier) => supplier.supplierId === id ? updated : supplier));
    const labSuppliers = await suppliersApi.listSuppliers(await user.getIdToken(), "lab");
    setLabs(labSuppliers.map(legacyLab));
  };
  const removeLabOrder = async (id: string, reason: string) => {
    const user = clinicAuth.currentUser;
    const current = labOrderRows.find((order) => order.labOrderId === id);
    if (!user || !current) throw new Error("Lab order changed. Refresh the tracker and try again.");
    const saved = await labsApi.updateLabOrder(await user.getIdToken(), id, { status: "cancelled", receptionNote: reason, expectedRowVersion: current.rowVersion });
    setLabOrderRows((rows) => rows.map((order) => order.labOrderId === id ? saved : order));
  };
  return (
    <>
      {labOrderError && <div role="alert" style={{ margin: "12px 0", padding: "10px 12px", border: "1px solid #f0c5c5", background: "#fff7f7", color: "#9f1239" }}>{labOrderError}</div>}
      <LabTrackerView
        orders={labOrders}
        removedOrders={labOrders.filter((order) => Boolean(order.voidedAt))}
        labs={labs}
        labsLoading={newPatientReferences.status !== "ready" || labOrdersLoading}
        ordersRefreshing={labOrdersRefreshing}
        onUpdateOrderStatus={updateLabOrderStatus}
        onUpdateOrder={updateLabOrder}
        onAddLab={addLab}
        onUpdateLab={updateLab}
        onRemoveOrder={removeLabOrder}
        onRestoreOrder={async () => { throw new Error("Cancelled lab orders are preserved for audit and cannot be restored."); }}
        pendingRequests={labOrderRows.filter((order) => order.status === "pending_assignment")}
        onAssignPendingRequest={async (id, input) => {
          const user = clinicAuth.currentUser;
          if (!user) throw new Error("Sign in again before assigning this lab request.");
          const saved = await labsApi.assignLabOrder(await user.getIdToken(), id, input);
          setLabOrderRows((rows) => rows.map((order) => order.labOrderId === id ? saved : order));
        }}
      />
    </>
  );
}

/** Clinic care workspace backed by authenticated Worker feature APIs. */
export function ClinicCareWorkspace(props: Props) {
  return <ClinicRoleProvider role={props.role}><div className="clinicCareWorkspace"><SnackbarProvider><ClinicCareViews {...props} /></SnackbarProvider></div></ClinicRoleProvider>;
}
