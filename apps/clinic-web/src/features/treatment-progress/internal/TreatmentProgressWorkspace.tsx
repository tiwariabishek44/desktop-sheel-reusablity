"use client";

import { treatmentProgressApi } from "@/features/treatment-progress/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import { History, Search } from "lucide-react";
import { formatDateShort } from "@/features/patients/model/domain";
import { DataTable, EmptyState, Page, PageHeader, RowActions, SearchBox, Select } from "@/shared/ui/workspace-primitives";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { TreatmentProgressRow } from "@/features/patients/types";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

export function TreatmentProgressWorkspace({ onOpenPatient }: {
  onOpenPatient: (patientId: string) => void;
}) {
  const [patients, setPatients] = useState<TreatmentProgressRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("all");
  useClinicPageLoading("Treatment Progress", loading);

  const reload = useCallback(async () => {
    const user = clinicAuth.currentUser;
    if (!user) {
      setError("Sign in again to load treatment progress.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setPatients(await treatmentProgressApi.treatmentProgress(await user.getIdToken()));
    } catch (cause) {
      setPatients([]);
      setError(cause instanceof Error ? cause.message : "Treatment progress could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  useClinicPageRefresh(useMemo(() => ({
    key: "treatment-progress",
    label: "Treatment Progress",
    refresh: reload,
    successMessage: "Treatment Progress is up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [loading, reload]));

  const doctorOptions = useMemo(() => {
    const roster = new Set(patients.flatMap((patient) => patient.doctorNames));
    return Array.from(roster).sort();
  }, [patients]);
  const duePatients = patients.filter((patient) => {
    const matchesSearch = patient.fullName.toLowerCase().includes(searchTerm.toLowerCase()) || patient.patientNumber.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch && (doctorFilter === "all" || patient.doctorNames.includes(doctorFilter));
  });

  return <Page sheet>
    <PageHeader title="Treatment Progress" icon={<History size={17} style={{ color: "var(--acc)" }} />} subtitle={loading ? "Loading active treatment plans…" : error ? "Treatment progress is temporarily unavailable" : `${duePatients.length} patients with active, incomplete treatment plans requiring follow-up visits`} />
    <DataTable<TreatmentProgressRow>
      rows={duePatients}
      rowKey={(patient) => patient.patientId}
      noun="patients"
      square
      loading={loading}
      loadingLabel="Loading treatment progress…"
      filters={<div style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", flexWrap: "wrap" }}>
        <SearchBox placeholder="Search by name or ID..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
        <Select value={doctorFilter} onChange={(event) => setDoctorFilter(event.target.value)} title="Filter by Doctor" style={{ width: "auto" }}>
          <option value="all">All Doctors</option>
          {doctorOptions.map((doctor) => <option key={doctor} value={doctor}>{doctor}</option>)}
        </Select>
      </div>}
      empty={loading ? null : <EmptyState icon={<Search size={26} />} message={error ?? "No patients found due to return."}>{error ? <ClinicActionButton size="compact" onClick={() => void reload()}>Try again</ClinicActionButton> : null}</EmptyState>}
      columns={[
        { key: "sn", header: "S.N.", align: "center", width: 44, render: (_patient, index) => <span style={{ color: "var(--ink-3)", fontWeight: "var(--fw-medium)" }}>{index + 1}</span> },
        { key: "name", header: "Patient", sortable: true, value: (patient) => patient.fullName, render: (patient) => <span style={{ fontWeight: "var(--fw-medium)", color: "var(--ink-1)" }}>{patient.fullName}</span> },
        { key: "patientNumber", header: "Record ID", sortable: true, value: (patient) => patient.patientNumber, render: (patient) => <span style={{ fontWeight: "var(--fw-medium)", fontVariantNumeric: "tabular-nums" }}>{patient.patientNumber}</span> },
        { key: "planTitle", header: "Treatment Plan", render: (patient) => <div style={{ maxWidth: "280px", fontWeight: "var(--fw-medium)", color: "var(--ink-1)", lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textOverflow: "ellipsis" }} title={patient.planTitle || "General Consultation"}>{patient.planTitle || "General Consultation"}</div> },
        { key: "progress", header: "Progress", render: (patient) => <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)" }}><span style={{ fontWeight: "var(--fw-medium)", fontVariantNumeric: "tabular-nums", color: "#6366f1" }}>{patient.completedStages} / {patient.totalStages}</span><span style={{ fontSize: "var(--fs-13)", color: "var(--ink-1)" }}>stages done</span></div> },
        { key: "return", header: "Next return", sortable: true, value: (patient) => patient.nextReturnOn ?? "9999-12-31", render: (patient) => patient.nextReturnOn ? formatDateShort(patient.nextReturnOn) : <span style={{ color: "var(--ink-3)" }}>Not scheduled</span> },
        { key: "actions", header: "Actions", align: "right", render: (patient) => <RowActions><ClinicActionButton size="compact" onClick={() => onOpenPatient(patient.patientId)}>Detail</ClinicActionButton></RowActions> },
      ]}
    />
  </Page>;
}
