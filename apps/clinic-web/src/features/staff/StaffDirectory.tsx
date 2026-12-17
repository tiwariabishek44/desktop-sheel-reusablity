"use client";

import { staffApi } from "@/features/staff/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Plus, Search, ShieldCheck, UsersRound } from "lucide-react";
import { ClinicDataTable } from "@/shared/ui/ClinicDataTable";
import { ClinicApiError } from "@/shared/api/httpClient";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { StaffProfile, StaffType, StaffWriteInput } from "@/features/staff/types";
import { StaffDetailPage } from "./StaffDetailPage";
import { AddStaffModal } from "./AddStaffModal";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { ClinicPageRefreshAction, useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";
import { useClinicRouteState } from "@/shell/routing/useClinicRouteState";
import { formatBSShort } from "@/shared/dates/nepaliDate";
import styles from "./StaffDirectory.module.css";

const formatNpr = (value: number | null) => `Rs ${new Intl.NumberFormat("en-NP").format(value ?? 0)}`;
const staffGroup = (type: StaffType) => type === "doctor" ? "Clinician" : "Support staff";
const staffTypeLabel = (type: StaffType) => ({ doctor: "Doctor", helper: "Support", receptionist: "Reception", other: "Other" })[type];

export function StaffDirectory() {
  const { showSuccess } = useClinicSnackbar();
  const { route, openDetail, closeDetail, patch } = useClinicRouteState();
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = route.params.search ?? "";
  const typeFilter = (route.params.status as "all" | StaffType | undefined) ?? "all";
  useClinicPageLoading("Staff", loading);

  const token = useCallback(async () => {
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Your clinic login has expired. Sign in again.");
    return user.getIdToken();
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setStaff(await staffApi.listStaff(await token())); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The staff directory could not be loaded."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);
  useClinicPageRefresh(useMemo(() => ({
    key: "staff-directory",
    label: "Staff",
    refresh: load,
    successMessage: "Staff directory is up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [load, loading]));
  const selectedStaff = staff.find((member) => member.staffId === route.params.staffId) ?? null;
  useEffect(() => {
    if (!loading && route.params.staffId && !selectedStaff) patch({ staffId: null }, "replace");
  }, [loading, patch, route.params.staffId, selectedStaff]);

  const activeCount = useMemo(() => staff.filter((member) => member.status === "active").length, [staff]);
  const visibleStaff = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return staff.filter((member) => {
      const matchesType = typeFilter === "all" || member.staffType === typeFilter;
      const searchable = [member.fullName, member.jobTitle, member.phone, member.email, staffTypeLabel(member.staffType)].filter(Boolean).join(" ").toLocaleLowerCase();
      return matchesType && (!query || searchable.includes(query));
    });
  }, [search, staff, typeFilter]);

  function beginCreate() { setShowCreate(true); setCreateError(null); }

  async function createStaff(input: StaffWriteInput) {
    setSaving(true); setCreateError(null);
    try {
      const created = await staffApi.createStaff(await token(), input);
      setStaff((current) => [created, ...current]);
      setShowCreate(false);
      showSuccess("Staff member added.");
    } catch (cause) {
      setCreateError(cause instanceof ClinicApiError ? cause.message : "The staff member could not be added.");
    } finally { setSaving(false); }
  }

  function updateStaff(updated: StaffProfile) {
    setStaff((current) => current.map((member) => member.staffId === updated.staffId ? updated : member));
  }

  if (selectedStaff) return <StaffDetailPage onBack={() => closeDetail("staffId")} onUpdated={updateStaff} staff={selectedStaff} />;

  const isEmptyDirectory = !loading && !error && staff.length === 0;

  return <section className={`staffWorkspace ${styles.workspace}`} aria-labelledby="staff-page-title">
    <header className={styles.pageHeader}>
      <div><p className="eyebrow">Clinic roster</p><h1 id="staff-page-title">Your clinic team</h1><p>Keep employment records, roles, and contact details in one calm operational workspace.</p></div>
      <div className={styles.headerActions}><ClinicPageRefreshAction placement="page-action" /><button className={`primaryAction ${styles.addButton}`} onClick={beginCreate} type="button"><Plus aria-hidden="true" size={16} /> Add staff member</button></div>
    </header>
    {error && staff.length > 0 ? <p className="staffError" role="alert">{error}</p> : null}
    <div className={styles.directoryTable}>
      <ClinicDataTable<StaffProfile>
        rows={visibleStaff}
        rowKey={(member) => member.staffId}
        noun="staff members"
        minWidth={1040}
        loading={loading}
        loadingLabel="Loading staff directory…"
        error={!loading && staff.length === 0 ? error : null}
        errorHint="Try refreshing the page or check the clinic connection."
        filters={staff.length > 0 ? <div aria-label="Staff filters" className={styles.toolbar}>
          <label className={styles.searchField}><Search aria-hidden="true" size={15} /><span className="srOnly">Search staff</span><input onChange={(event) => patch({ search: event.target.value || null })} placeholder="Search name, role, phone, or email…" type="search" value={search} /></label>
          <label className={styles.typeFilter}><span className="srOnly">Filter by staff type</span><select onChange={(event) => patch({ status: event.target.value === "all" ? null : event.target.value })} value={typeFilter}><option value="all">All staff types</option><option value="doctor">Clinicians</option><option value="helper">Support staff</option><option value="receptionist">Reception</option><option value="other">Other</option></select></label>
          <p><strong>{activeCount}</strong> active staff</p>
        </div> : undefined}
        empty={loading || error ? null : isEmptyDirectory ? <section className={styles.emptyState}><div className={styles.emptyArtwork}><UsersRound aria-hidden="true" size={28} /><span><ShieldCheck aria-hidden="true" size={15} /></span></div><p className={styles.emptyKicker}>Build your care team</p><h2>Start with the people who keep the clinic moving.</h2><p>Use the Add staff member action above to add doctors, receptionists, and support staff. You can record their role, contact details, joining date, and salary when you are ready.</p><div className={styles.emptySteps}><span><b>1</b>Add a team member</span><span><b>2</b>Set their role</span><span><b>3</b>Keep their record current</span></div></section> : <div className="staffNoResults"><strong>No staff match these filters.</strong><button className="secondaryAction" onClick={() => patch({ search: null, status: null })} type="button">Clear filters</button></div>}
        columns={[
          { key: "member", header: "Staff member", width: "28%", sortable: true, value: (member) => member.fullName, render: (member) => <div className="staffMemberCell"><span className="staffAvatar">{member.fullName.split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toUpperCase()}</span><span><strong>{member.fullName}</strong>{member.email || member.phone ? <small>{member.email ?? member.phone}</small> : null}</span></div> },
          { key: "role", header: "Role / title", width: "18%", sortable: true, value: (member) => member.jobTitle ?? staffTypeLabel(member.staffType), render: (member) => member.jobTitle ?? staffTypeLabel(member.staffType) },
          { key: "type", header: "Staff type", width: "13%", render: (member) => <span className={`staffTypeBadge ${member.staffType === "doctor" ? "clinician" : "support"}`}>{staffGroup(member.staffType)}</span> },
          { key: "joined", header: "Joined date", width: "13%", sortable: true, value: (member) => member.joinedOn, render: (member) => formatBSShort(member.joinedOn) },
          { key: "salary", header: "Base salary", width: "13%", align: "right", sortable: true, value: (member) => member.baseSalaryAmount ?? 0, render: (member) => formatNpr(member.baseSalaryAmount) },
          { key: "status", header: "Status", width: "9%", render: (member) => <span className={`staffStatus ${member.status}`}>{member.status}</span> },
          { key: "actions", header: "", width: "6%", align: "right", render: (member) => <button className={styles.detailButton} onClick={() => openDetail("staffId", member.staffId)} type="button">View <ArrowRight aria-hidden="true" size={14} /></button> },
        ]}
      />
    </div>
    {showCreate ? <AddStaffModal busy={saving} error={createError} onClose={() => { setShowCreate(false); setCreateError(null); }} onCreate={createStaff} /> : null}
  </section>;
}
