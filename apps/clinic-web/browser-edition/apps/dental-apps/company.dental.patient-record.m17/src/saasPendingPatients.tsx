import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock3, SearchX } from "lucide-react";
import { dateLabel, useApp } from "./main";
import type { PendingPatientIntake } from "./types";
import {
  DataTable,
  EmptyState,
  RowActions,
  SearchBox,
  StackCell,
} from "@/shared/ui/workspace-primitives";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { Chip } from "@/shared/ui/workspace-primitives/Feedback";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

function sexLabel(sex: PendingPatientIntake["sex"]): string {
  if (sex === "not_recorded") return "Not recorded";
  return sex.charAt(0).toUpperCase() + sex.slice(1);
}

export function SaaSPendingPatients({ onReview }: {
  onReview: (patientIntakeId: string) => void;
}) {
  const { api } = useApp();
  const [rows, setRows] = useState<PendingPatientIntake[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void api.pendingIntakes().then((items) => {
      if (active) setRows(items);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Pending patients could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, revision]);

  const refresh = useCallback(async () => {
    setRevision((value) => value + 1);
  }, []);
  useClinicPageRefresh(useMemo(() => ({
    key: "patient-record-pending-intakes",
    label: "Pending Patients",
    refresh,
    successMessage: "Pending patient submissions are up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [loading, refresh]));

  const query = search.trim().toLocaleLowerCase();
  const filteredRows = useMemo(() => {
    if (!query) return rows;
    return rows.filter((row) => [row.fullName, row.phone, row.address]
      .some((value) => value?.toLocaleLowerCase().includes(query)));
  }, [query, rows]);
  const emptyState = rows.length === 0
    ? <EmptyState
        icon={<Clock3 size={28} />}
        message="No pending patient submissions"
        hint="Patient details submitted through your clinic's intake form will appear here for review."
      />
    : <EmptyState
        icon={<SearchX size={28} />}
        message="No pending patients match this search"
        hint="Try searching by patient name, phone number, or address."
      >
        <button className="btn btn-secondary btn-sm" onClick={() => setSearch("")} type="button">Clear search</button>
      </EmptyState>;

  return <section aria-label="Pending patients">
    <p style={{ margin: "0 0 12px", color: "var(--ink-2)", fontSize: "var(--fs-14)", lineHeight: 1.5 }}>
      Review patient details submitted through your clinic's intake form before creating a clinical record.
    </p>
    <DataTable<PendingPatientIntake>
      rows={filteredRows}
      standardPage
      rowKey={(row) => row.patientIntakeId}
      noun="pending patients"
      pageSize={10}
      filters={(
        <>
          <SearchBox
            aria-label="Search pending patients"
            placeholder="Search by name, phone, or address…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <span aria-live="polite" style={{ marginLeft: "auto", color: "var(--ink-3)", fontSize: "var(--fs-13)", whiteSpace: "nowrap" }}>
            {loading ? "Loading…" : `${filteredRows.length} ${filteredRows.length === 1 ? "pending patient" : "pending patients"}`}
          </span>
        </>
      )}
      loading={loading}
      loadingLabel="Loading pending patients…"
      error={error ? `Couldn't load pending patients — ${error}` : undefined}
      errorHint="Check the clinic session and Worker connection, then refresh this page."
      empty={emptyState}
      columns={[
        {
          key: "fullName",
          header: "Patient",
          value: (row) => row.fullName,
          render: (row, index) => <StackCell
            avatar={index + 1}
            primary={row.fullName}
            secondary={row.address || "Address not provided"}
            badge={<Chip tone="warn">Pending</Chip>}
          />,
        },
        {
          key: "ageYears",
          header: "Age / Sex",
          value: (row) => row.ageYears,
          render: (row) => `${row.ageYears} yrs / ${sexLabel(row.sex)}`,
          nowrap: true,
        },
        {
          key: "phone",
          header: "Phone",
          value: (row) => row.phone ?? "",
          render: (row) => row.phone || "Phone not recorded",
        },
        {
          key: "submittedAt",
          header: "Submitted",
          value: (row) => row.submittedAt,
          render: (row) => <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{dateLabel(row.submittedAt)}</span>,
          nowrap: true,
        },
        {
          key: "actions",
          header: "Actions",
          align: "right",
          render: (row) => <RowActions>
            <ClinicActionButton size="compact" onClick={() => onReview(row.patientIntakeId)}>Review</ClinicActionButton>
          </RowActions>,
        },
      ]}
    />
  </section>;
}
