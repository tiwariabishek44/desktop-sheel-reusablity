"use client";

import { staffApi } from "@/features/staff/api";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { FileText, FolderLock, Pencil, Stethoscope, Upload, UsersRound, WalletCards } from "lucide-react";
import { ClinicApiError } from "@/shared/api/httpClient";
import { ClinicModal } from "@/shared/ui/ClinicModal";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import { trackClinicWrite } from "@/shared/api/clinicWriteTracker";
import { staffDocumentMimeTypes, type StaffClinicalWorkRow, type StaffDocument, type StaffProfile, type StaffType, type StaffWriteInput } from "@/features/staff/types";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { ClinicDataTable } from "@/shared/ui/ClinicDataTable";
import { RowActions } from "@/shared/ui/ClinicTable";
import MonthPicker from "@/shared/dates/MonthPicker";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import { bsMonthToADRange, formatBSShort } from "@/shared/dates/nepaliDate";
import { Page, PageHeader, StatTile, Tabs, TileGrid } from "@/shared/ui/workspace-primitives";
import { payrollApi } from "@/features/finance/payroll/api";
import type { ClinicSalaryPayout } from "@/features/finance/payroll/types";
import { formatBSMonthYear } from "@/shared/dates/bikramSambat";
import styles from "./StaffDetailPage.module.css";

type Tab = "profile" | "work" | "salary" | "documents";
// Temporary UI-only hold: staff documents remain retained and their API stays
// intact, but clinic users must not see or load this unfinished surface.
const privateDocumentsVisible = false;
type Draft = {
  fullName: string;
  staffType: StaffType;
  jobTitle: string;
  phone: string;
  email: string;
  joinedOn: string;
  baseSalaryAmount: string;
  status: "active" | "inactive";
};

const asDraft = (staff: StaffProfile): Draft => ({
  fullName: staff.fullName,
  staffType: staff.staffType,
  jobTitle: staff.jobTitle ?? "",
  phone: staff.phone ?? "",
  email: staff.email ?? "",
  joinedOn: staff.joinedOn,
  baseSalaryAmount: staff.baseSalaryAmount?.toString() ?? "",
  status: staff.status,
});

const asInput = (draft: Draft): StaffWriteInput => ({
  ...draft,
  jobTitle: draft.jobTitle || null,
  phone: draft.phone || null,
  email: draft.email || null,
  baseSalaryAmount: draft.baseSalaryAmount === "" ? null : Number(draft.baseSalaryAmount),
});

const formatNpr = (amount: number | null) => `Rs ${new Intl.NumberFormat("en-NP").format(amount ?? 0)}`;
const labelForType = (type: StaffType) => type === "doctor" ? "Clinician" : type === "receptionist" ? "Reception" : type === "helper" ? "Support staff" : "Other staff";
const salaryTypeLabels = { advance: "Advance", salary: "Salary", adjustment: "Adjustment", other: "Other" } as const;
const salaryMethodLabels = { cash: "Cash", bank_transfer: "Bank transfer", other: "Other" } as const;
function formatPayPeriod(value: string) {
  const match = /^(\d{4})-(\d{1,2})$/.exec(value);
  return match ? formatBSMonthYear(Number(match[1]), Number(match[2])) : value;
}

type Props = { staff: StaffProfile; onBack: () => void; onUpdated: (staff: StaffProfile) => void };

export function StaffDetailPage({ staff, onBack, onUpdated }: Props) {
  const { showSuccess } = useClinicSnackbar();
  const [profile, setProfile] = useState(staff);
  const [draft, setDraft] = useState<Draft>(() => asDraft(staff));
  const [activeTab, setActiveTab] = useState<Tab>("profile");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [documents, setDocuments] = useState<StaffDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(privateDocumentsVisible);
  const [uploading, setUploading] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState<StaffDocument | null>(null);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [clinicalWork, setClinicalWork] = useState<StaffClinicalWorkRow[]>([]);
  const [clinicalWorkLoading, setClinicalWorkLoading] = useState(false);
  const [clinicalWorkMonth, setClinicalWorkMonth] = useState("all");
  const [salaryPayouts, setSalaryPayouts] = useState<ClinicSalaryPayout[]>([]);
  const [salaryLoading, setSalaryLoading] = useState(false);
  const [salaryMonth, setSalaryMonth] = useState("all");
  const [error, setError] = useState<string | null>(null);
  useClinicPageLoading("Staff", privateDocumentsVisible && documentsLoading, {
    title: "Opening staff profile…",
    message: "Loading employment details.",
  });

  useEffect(() => { setProfile(staff); setDraft(asDraft(staff)); setEditing(false); setActiveTab("profile"); setClinicalWork([]); setClinicalWorkMonth("all"); setSalaryPayouts([]); setSalaryMonth("all"); setError(null); }, [staff]);

  const token = useCallback(async () => {
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Your clinic login has expired. Sign in again.");
    return user.getIdToken();
  }, []);

  const loadDocuments = useCallback(async () => {
    setDocumentsLoading(true);
    try {
      setDocuments(await staffApi.listStaffDocuments(await token(), profile.staffId));
    } finally {
      setDocumentsLoading(false);
    }
  }, [profile.staffId, token]);

  useEffect(() => {
    if (!privateDocumentsVisible) return;
    void loadDocuments().catch((cause) => setError(cause instanceof Error ? cause.message : "Private documents could not be loaded."));
  }, [loadDocuments]);

  const loadClinicalWork = useCallback(async () => {
    if (profile.staffType !== "doctor") { setClinicalWork([]); return; }
    const parts = clinicalWorkMonth === "all" ? null : clinicalWorkMonth.split("-").map(Number);
    const range = parts ? bsMonthToADRange(parts[0], parts[1]) : null;
    if (parts && !range) throw new Error("Choose a valid report month.");
    setClinicalWorkLoading(true);
    try {
      setClinicalWork(await staffApi.listStaffClinicalWork(await token(), profile.staffId, range?.start, range?.end));
    } finally {
      setClinicalWorkLoading(false);
    }
  }, [clinicalWorkMonth, profile.staffId, profile.staffType, token]);

  useEffect(() => {
    if (activeTab !== "work") return;
    void loadClinicalWork().catch((cause) => setError(cause instanceof Error ? cause.message : "Clinical work could not be loaded."));
  }, [activeTab, loadClinicalWork]);

  const loadSalaryPayouts = useCallback(async () => {
    setSalaryLoading(true);
    try {
      const payouts = await payrollApi.listSalaryPayouts(await token());
      setSalaryPayouts(payouts.filter((payout) => payout.staffId === profile.staffId));
    } finally {
      setSalaryLoading(false);
    }
  }, [profile.staffId, token]);

  useEffect(() => {
    if (activeTab !== "salary") return;
    void loadSalaryPayouts().catch((cause) => setError(cause instanceof Error ? cause.message : "Salary information could not be loaded."));
  }, [activeTab, loadSalaryPayouts]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(null);
    try {
      const saved = await staffApi.updateStaff(await token(), profile.staffId, { ...asInput(draft), expectedRowVersion: profile.rowVersion });
      setProfile(saved); setDraft(asDraft(saved)); onUpdated(saved); setEditing(false); showSuccess("Staff profile updated.");
    } catch (cause) {
      setError(cause instanceof ClinicApiError ? cause.message : "The staff profile could not be saved.");
    } finally { setSaving(false); }
  }

  async function uploadDocument(file: File | undefined) {
    if (!file) return;
    if (!(staffDocumentMimeTypes as readonly string[]).includes(file.type) || file.size < 1 || file.size > 25 * 1024 * 1024) { setError("Choose a PDF, PNG, JPG, or WebP file up to 25 MB."); return; }
    setUploading(true); setError(null);
    try {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const intent = await staffApi.createStaffDocumentUploadIntent(await token(), profile.staffId, { documentType: "other", displayFilename: file.name, mimeType: file.type as StaffDocument["mimeType"], byteSize: file.size, checksum, expiresOn: null });
      const idToken = await token();
      const uploaded = await trackClinicWrite(() => fetch(intent.uploadUrl, { method: "PUT", headers: { ...intent.uploadHeaders, authorization: `Bearer ${idToken}` }, body: file }));
      if (!uploaded.ok) throw new Error("The private document upload was not accepted. Please try again.");
      await staffApi.finaliseStaffDocument(await token(), profile.staffId, intent.document.staffDocumentId);
      await loadDocuments(); showSuccess("Staff document uploaded.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The staff document could not be uploaded."); }
    finally { setUploading(false); }
  }

  async function openDocument(document: StaffDocument) {
    try {
      const documentUrl = await staffApi.staffDocumentDownload(await token(), profile.staffId, document.staffDocumentId);
      window.open(documentUrl, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(documentUrl), 60_000);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The staff document could not be opened."); }
  }

  async function withdrawDocument() {
    if (!withdrawTarget || !withdrawReason.trim() || withdrawing) return;
    setWithdrawing(true); setError(null);
    try { await staffApi.withdrawStaffDocument(await token(), profile.staffId, withdrawTarget.staffDocumentId, withdrawReason.trim()); await loadDocuments(); setWithdrawTarget(null); setWithdrawReason(""); showSuccess("Staff document withdrawn."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The staff document could not be withdrawn."); }
    finally { setWithdrawing(false); }
  }

  const clinicalWorkTotal = useMemo(() => clinicalWork.reduce((total, row) => total + row.chargeAmount, 0), [clinicalWork]);
  const visibleSalaryPayouts = useMemo(() => salaryPayouts.filter((payout) => salaryMonth === "all" || payout.payPeriod === salaryMonth), [salaryMonth, salaryPayouts]);
  const recordedSalaryPayouts = useMemo(() => visibleSalaryPayouts.filter((payout) => payout.status === "recorded"), [visibleSalaryPayouts]);
  const salaryPaidTotal = useMemo(() => recordedSalaryPayouts.reduce((sum, payout) => sum + payout.amount, 0), [recordedSalaryPayouts]);
  const salaryBonusTotal = useMemo(() => recordedSalaryPayouts.reduce((sum, payout) => sum + payout.bonusAmount, 0), [recordedSalaryPayouts]);
  const staffSubtitle = [profile.jobTitle || labelForType(profile.staffType), profile.phone, profile.email].filter(Boolean).join(" · ");
  const neutralTone = { tone: "#8b8b9a", toneBg: "#f1f0f5", toneNum: "var(--ink-1)" };
  const activeTone = profile.status === "active"
    ? { tone: "var(--ok)", toneBg: "#eaf7f0", toneNum: "var(--ok)" }
    : { tone: "var(--warn)", toneBg: "#fff7ed", toneNum: "var(--warn)" };

  return <Page sheet>
    <PageHeader back={{ label: "Staff list", onClick: onBack }} icon={<UsersRound aria-hidden="true" size={17} style={{ color: "var(--acc)" }} />} subtitle={staffSubtitle} title={profile.fullName}>
      {!editing ? <button className={`primaryAction ${styles.editButton}`} onClick={() => setEditing(true)} type="button"><Pencil aria-hidden="true" size={15} /> Edit profile</button> : null}
    </PageHeader>
    <Tabs active={activeTab} onChange={(tab) => setActiveTab(tab as Tab)} tabs={[
      { key: "profile", label: "Staff info" },
      { key: "work", label: "Work done", icon: <Stethoscope aria-hidden="true" size={14} /> },
      { key: "salary", label: "Salary info", icon: <WalletCards aria-hidden="true" size={14} /> },
      ...(privateDocumentsVisible ? [{ key: "documents", label: `Private documents (${documents.filter((item) => item.status === "active").length})` }] : []),
    ]} />
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {activeTab === "profile" && !editing ? <TileGrid>
      <StatTile label="Staff type" tone={neutralTone} value={labelForType(profile.staffType)} />
      <StatTile label="Joined date" tone={neutralTone} value={formatBSShort(profile.joinedOn)} />
      <StatTile label="Base salary" tone={neutralTone} value={formatNpr(profile.baseSalaryAmount)} />
      <StatTile label="Status" tone={activeTone} value={profile.status === "active" ? "Active" : "Inactive"} />
    </TileGrid> : null}
      {activeTab === "profile" && editing ? <form className={styles.form} onSubmit={(event) => void save(event)}>
        <label>Full name<input required maxLength={160} onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} value={draft.fullName} /></label>
        <label>Staff type<select onChange={(event) => setDraft({ ...draft, staffType: event.target.value as StaffType })} value={draft.staffType}><option value="doctor">Doctor (Clinician)</option><option value="helper">Support staff</option><option value="receptionist">Reception</option><option value="other">Other</option></select></label>
        <label>Role designation<input maxLength={120} onChange={(event) => setDraft({ ...draft, jobTitle: event.target.value })} placeholder="e.g. Orthodontist, Lead Receptionist" value={draft.jobTitle} /></label>
        <label>Monthly base salary (NPR)<input min="0" onChange={(event) => setDraft({ ...draft, baseSalaryAmount: event.target.value })} step="1" type="number" value={draft.baseSalaryAmount} /></label>
        <label>Joined date<DatePicker fluid onChange={(joinedOn) => setDraft({ ...draft, joinedOn })} value={draft.joinedOn} /></label>
        <label>Phone<input maxLength={40} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} placeholder="+977 …" value={draft.phone} /></label>
        <label>Email (optional)<input maxLength={254} onChange={(event) => setDraft({ ...draft, email: event.target.value })} placeholder="name@clinic.com" type="email" value={draft.email} /></label>
        <label>Status<select onChange={(event) => setDraft({ ...draft, status: event.target.value as Draft["status"] })} value={draft.status}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <div className={styles.formActions}><button className="secondaryAction" disabled={saving} onClick={() => { setDraft(asDraft(profile)); setEditing(false); setError(null); }} type="button">Cancel</button><button className="primaryAction" disabled={saving} type="submit">{saving ? "Saving…" : "Save changes"}</button></div>
      </form> : null}
    {activeTab === "work" ? profile.staffType !== "doctor" ? <section className={styles.noClinicalWork}>
        <span><Stethoscope aria-hidden="true" size={20} /></span>
        <div><h2>Clinical work is recorded for doctors only.</h2><p>This staff member’s operational activity is not part of treatment-stage reporting.</p></div>
    </section> : <section className={styles.workReport} aria-label={`Completed clinical work for ${profile.fullName}`}>
        <ClinicDataTable<StaffClinicalWorkRow>
          rows={clinicalWork}
          rowKey={(work) => work.stageId}
          noun="completed stages"
          minWidth={1120}
          loading={clinicalWorkLoading}
          loadingLabel="Loading completed clinical work…"
          title={<div className={styles.workTableTitle}>
            <span className={styles.workTableIcon}><Stethoscope aria-hidden="true" size={17} /></span>
            <div><h3>Completed treatment stages</h3><p>Clinical work attributed to this doctor.</p></div>
          </div>}
          filters={<div className={styles.workFilters}>
            <MonthPicker allowAll allLabel="All months" value={clinicalWorkMonth} onChange={setClinicalWorkMonth} />
            <span className={styles.workCount}><strong>{clinicalWork.length}</strong><small>Completed stages</small></span>
            <span className={styles.workTotal}><strong>{formatNpr(clinicalWorkTotal)}</strong><small>Total clinical work value</small></span>
            <small className={styles.workHint}>Clinical work value is not salary or commission.</small>
          </div>}
          empty={<p className={styles.empty}>No completed treatment stages are attributed to this doctor for the selected month.</p>}
          columns={[
            { key: "completedOn", header: "Date", width: "10%", sortable: true, value: (work) => work.completedOn, render: (work) => <span className={styles.workDate}>{formatBSShort(work.completedOn)}</span>, nowrap: true },
            { key: "patient", header: "Patient", width: "16%", sortable: true, value: (work) => work.patientName, render: (work) => <span className={styles.patientCell}><strong>{work.patientName}</strong><small>{work.patientNumber}</small></span> },
            { key: "complaint", header: "Chief complaint / case", width: "18%", sortable: true, value: (work) => work.chiefComplaint, render: (work) => <span className={styles.caseCell}>{work.chiefComplaint}</span> },
            { key: "protocol", header: "Treatment protocol", width: "15%", sortable: true, value: (work) => work.protocolName, render: (work) => <span className={styles.protocolCell}>{work.protocolName}</span> },
            { key: "stage", header: "Completed stage", width: "16%", sortable: true, value: (work) => work.stageName, render: (work) => <span className={styles.stageBadge}>{work.stageName}</span> },
            { key: "tooth", header: "Tooth", width: "8%", value: (work) => work.toothScope, render: (work) => work.toothScope ? <span className={styles.toothBadge}>{work.toothScope}</span> : "—", nowrap: true },
            { key: "chargeAmount", header: "Stage value", width: "10%", align: "right", sortable: true, value: (work) => work.chargeAmount, render: (work) => <strong className={styles.workValue}>{formatNpr(work.chargeAmount)}</strong>, nowrap: true },
            { key: "supportingDoctors", header: "Supporting doctor(s)", width: "16%", value: (work) => work.supportingDoctors.join(" "), render: (work) => work.supportingDoctors.length ? <span className={styles.supportingDoctors}>{work.supportingDoctors.join(" · ")}</span> : <span className={styles.mutedValue}>None</span> },
          ]}
        />
    </section> : null}
    {activeTab === "salary" ? <section className={styles.salaryReport} aria-label={`Salary information for ${profile.fullName}`}>
      <div className={styles.salarySummary}>
        <article><span>Monthly base salary</span><strong>{formatNpr(profile.baseSalaryAmount)}</strong><small>Current staff profile value</small></article>
        <article><span>Paid in selection</span><strong>{formatNpr(salaryPaidTotal)}</strong><small>{recordedSalaryPayouts.length} recorded payment{recordedSalaryPayouts.length === 1 ? "" : "s"}</small></article>
        <article><span>Bonus / adjustment</span><strong>{formatNpr(salaryBonusTotal)}</strong><small>Included in recorded totals</small></article>
      </div>
      <ClinicDataTable<ClinicSalaryPayout>
        rows={visibleSalaryPayouts}
        rowKey={(payout) => payout.salaryPayoutId}
        noun="salary payments"
        minWidth={1050}
        loading={salaryLoading}
        loadingLabel="Loading salary information…"
        title={<div className={styles.workTableTitle}><span className={styles.salaryTableIcon}><WalletCards aria-hidden="true" size={17} /></span><div><h3>Salary payment history</h3><p>Recorded payroll entries for this staff member.</p></div></div>}
        filters={<div className={styles.salaryFilters}><MonthPicker allowAll allLabel="All salary months" value={salaryMonth} onChange={setSalaryMonth} /><small>Voided entries remain visible for audit history.</small></div>}
        empty={<p className={styles.empty}>No salary payments have been recorded for this staff member in the selected month.</p>}
        columns={[
          { key: "payPeriod", header: "Salary month", width: "15%", sortable: true, value: (payout) => payout.payPeriod, render: (payout) => <strong className={styles.salaryPeriod}>{formatPayPeriod(payout.payPeriod)}</strong> },
          { key: "paidOn", header: "Paid on", width: "11%", sortable: true, value: (payout) => payout.paidOn, render: (payout) => formatBSShort(payout.paidOn), nowrap: true },
          { key: "payoutType", header: "Type", width: "10%", sortable: true, value: (payout) => payout.payoutType, render: (payout) => <span className={styles.salaryType}>{salaryTypeLabels[payout.payoutType]}</span> },
          { key: "baseAmount", header: "Base", width: "10%", align: "right", sortable: true, value: (payout) => payout.baseAmount, render: (payout) => formatNpr(payout.baseAmount), nowrap: true },
          { key: "bonusAmount", header: "Bonus / adjustment", width: "13%", align: "right", sortable: true, value: (payout) => payout.bonusAmount, render: (payout) => formatNpr(payout.bonusAmount), nowrap: true },
          { key: "amount", header: "Total paid", width: "11%", align: "right", sortable: true, value: (payout) => payout.amount, render: (payout) => <strong className={styles.workValue}>{formatNpr(payout.amount)}</strong>, nowrap: true },
          { key: "paymentMethod", header: "Method", width: "11%", sortable: true, value: (payout) => payout.paymentMethod, render: (payout) => salaryMethodLabels[payout.paymentMethod] },
          { key: "status", header: "Status", width: "9%", sortable: true, value: (payout) => payout.status, render: (payout) => <span className={`${styles.salaryStatus} ${payout.status === "voided" ? styles.salaryStatusVoided : ""}`}>{payout.status === "recorded" ? "Recorded" : "Voided"}</span> },
          { key: "details", header: "Reference / note", width: "18%", value: (payout) => `${payout.paymentReference ?? ""} ${payout.note ?? ""}`, render: (payout) => <span className={styles.salaryDetails}>{payout.paymentReference || payout.note || payout.voidReason || "—"}</span> },
        ]}
      />
    </section> : null}
    {privateDocumentsVisible && activeTab === "documents" ? <><header className={styles.documentHeader}><div><span className={styles.documentKicker}><FolderLock aria-hidden="true" size={15} /> Private files</span><h2>Private documents</h2><p>PDF or image (PNG, JPG, WebP), up to 25 MB. These files remain private to this clinic and are not visible in the staff directory.</p></div><div className={styles.uploadControls}><label className={styles.uploadButton}><Upload aria-hidden="true" size={15} /> {uploading ? "Uploading…" : "Upload document"}<input accept="application/pdf,image/png,image/jpeg,image/webp" disabled={uploading} onChange={(event) => void uploadDocument(event.target.files?.[0])} type="file" /></label></div></header><ClinicDataTable<StaffDocument>
        rows={documents}
        rowKey={(document) => document.staffDocumentId}
        noun="private documents"
        minWidth={620}
        loading={documentsLoading}
        loadingLabel="Loading private documents…"
        title={<div className={styles.tableTitle}><span className={styles.tableIcon}><FileText aria-hidden="true" size={16} /></span><div><h3>Document register</h3><p>Files attached to this staff profile.</p></div></div>}
        action={<span className={styles.documentCount}>{documents.filter((item) => item.status === "active").length} active</span>}
        empty={<p className={styles.empty}>No private documents have been added for this staff member.</p>}
        columns={[
          { key: "document", header: "Document", sortable: true, value: (document) => document.displayFilename, render: (document) => <strong>{document.displayFilename}</strong> },
          { key: "status", header: "Status", sortable: true, value: (document) => document.status, render: (document) => document.status },
          { key: "actions", header: "Actions", align: "right", render: (document) => <RowActions><button className={`secondaryAction ${styles.documentAction}`} onClick={() => void openDocument(document)} type="button">Open</button>{document.status === "active" ? <button className={`secondaryAction ${styles.withdrawAction}`} onClick={() => { setWithdrawTarget(document); setWithdrawReason(""); }} type="button">Withdraw</button> : null}</RowActions> },
        ]}
      /></> : null}
    {privateDocumentsVisible && withdrawTarget ? <ClinicModal closeDisabled={withdrawing} description="The file will no longer be active, but the original document and withdrawal reason remain in the clinic audit history." onClose={() => { if (!withdrawing) { setWithdrawTarget(null); setWithdrawReason(""); } }} size="small" title="Withdraw private document"><form className={styles.withdrawForm} onSubmit={(event) => { event.preventDefault(); void withdrawDocument(); }}><label>Reason for withdrawal<input autoFocus maxLength={500} onChange={(event) => setWithdrawReason(event.target.value)} placeholder="Why is this document being withdrawn?" required value={withdrawReason} /></label><div className={styles.formActions}><button className="secondaryAction" disabled={withdrawing} onClick={() => { setWithdrawTarget(null); setWithdrawReason(""); }} type="button">Cancel</button><button className="primaryAction" disabled={!withdrawReason.trim() || withdrawing} type="submit">{withdrawing ? "Withdrawing…" : "Withdraw document"}</button></div></form></ClinicModal> : null}
  </Page>;
}
