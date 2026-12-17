"use client";

import { clinicSettingsApi } from "@/features/clinic-settings/api";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Banknote, Building2, Clock3, Hash, Mail, MapPin, Phone, RotateCcw, ShieldCheck, TimerReset } from "lucide-react";
import { useClinicLoading, useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import type { ClinicProfile } from "@/features/clinic-settings/types";
import type { ClinicRole } from "@/shell/session/types";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import styles from "./ClinicProfileWorkspace.module.css";

type ClinicProfileWorkspaceProps = {
  role: ClinicRole;
  hasActiveTrial: boolean;
  onProfileSaved?: (profile: ClinicProfile) => void;
};

const optionalValue = (value: string | null) => value ?? "";
const cleanOptional = (value: string | null) => value?.trim() || null;

function comparableProfile(profile: ClinicProfile) {
  return {
    displayName: profile.displayName.trim(),
    legalName: cleanOptional(profile.legalName),
    address: cleanOptional(profile.address),
    phone: cleanOptional(profile.phone),
    email: cleanOptional(profile.email)?.toLocaleLowerCase() ?? null,
    timezone: profile.timezone.trim(),
    currency: profile.currency.trim().toUpperCase(),
    patientNumberPrefix: profile.patientNumberPrefix.trim().toUpperCase(),
  };
}

function clinicInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "CL";
}

function ClinicProfileSkeleton({ showActions }: { showActions: boolean }) {
  return (
    <>
      <span className={styles.srOnly} role="status">Loading clinic profile…</span>
      <div aria-hidden="true" className={`${styles.form} ${styles.skeleton}`}>
        <section className={styles.identitySummary}>
          <span className={styles.skeletonAvatar} />
          <div className={styles.skeletonCopy}>
            <span className={styles.skeletonLine} style={{ width: "7.5rem" }} />
            <span className={styles.skeletonLine} style={{ width: "12rem" }} />
            <span className={styles.skeletonLine} style={{ width: "9rem" }} />
          </div>
          <div className={styles.skeletonFacts}>
            {Array.from({ length: 3 }, (_, index) => <span className={styles.skeletonLine} key={index} />)}
          </div>
        </section>

        <div className={styles.formGrid}>
          <section className={styles.card}>
            <header><span className={styles.skeletonIcon} /><div className={styles.skeletonCopy}><span className={styles.skeletonLine} style={{ width: "9rem" }} /><span className={styles.skeletonLine} style={{ width: "15rem" }} /></div></header>
            <div className={styles.skeletonFields}>
              {Array.from({ length: 4 }, (_, index) => <span className={styles.skeletonField} key={index} />)}
              <span className={`${styles.skeletonField} ${styles.skeletonFieldWide}`} />
            </div>
          </section>
          <section className={styles.card}>
            <header><span className={styles.skeletonIcon} /><div className={styles.skeletonCopy}><span className={styles.skeletonLine} style={{ width: "8rem" }} /><span className={styles.skeletonLine} style={{ width: "13rem" }} /></div></header>
            <div className={styles.skeletonDefaults}>
              {Array.from({ length: 3 }, (_, index) => <span className={styles.skeletonField} key={index} />)}
            </div>
          </section>
        </div>

        {showActions ? <footer className={styles.skeletonActions}><span className={styles.skeletonLine} /><span className={styles.skeletonLine} /></footer> : null}
      </div>
    </>
  );
}

export function ClinicProfileWorkspace({ role, hasActiveTrial, onProfileSaved }: ClinicProfileWorkspaceProps) {
  const { beginOperation } = useClinicLoading();
  const { showError, showSuccess } = useClinicSnackbar();
  const [profile, setProfile] = useState<ClinicProfile | null>(null);
  const [draft, setDraft] = useState<ClinicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useClinicPageLoading("Clinic profile", loading);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again to load the clinic profile.");
      const next = await clinicSettingsApi.clinicProfile(await user.getIdToken());
      setProfile(next);
      setDraft(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Clinic profile could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  const isAdmin = role === "admin";
  const isDirty = useMemo(() => Boolean(profile && draft && JSON.stringify(comparableProfile(profile)) !== JSON.stringify(comparableProfile(draft))), [draft, profile]);
  const fieldsDisabled = !isAdmin || saving;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !profile || saving || !isAdmin || !isDirty) return;
    const finishLoading = beginOperation("Clinic profile", {
      title: "Saving clinic profile…",
      message: "Updating the clinic identity and workspace defaults.",
    });
    setSaving(true);
    setError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again before saving the clinic profile.");
      const normalized = comparableProfile(draft);
      const saved = await clinicSettingsApi.updateClinicProfile(await user.getIdToken(), {
        ...normalized,
        expectedRowVersion: profile.rowVersion,
      });
      setProfile(saved);
      setDraft(saved);
      onProfileSaved?.(saved);
      showSuccess("Clinic profile updated successfully.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Clinic profile could not be saved.";
      setError(message);
      showError(message);
    } finally {
      setSaving(false);
      finishLoading();
    }
  }

  function resetDraft() {
    if (!profile || saving) return;
    setDraft(profile);
    setError(null);
  }

  if (!draft) {
    return (
      <section aria-labelledby="clinic-profile-title" className={`clinicContent ${styles.workspace}`}>
        <header className={styles.header}>
          <div><p className="eyebrow">Clinic settings</p><h1 id="clinic-profile-title"><Building2 aria-hidden="true" size={22} /> Clinic profile</h1><p>Maintain the identity and operating defaults used across this clinic workspace.</p></div>
          <div className={styles.headerBadges}>
            <span className={`${styles.accessBadge} ${hasActiveTrial ? styles.trialBadge : styles.noTrialBadge}`}><TimerReset aria-hidden="true" size={14} />{hasActiveTrial ? "Trial" : "No trial"}</span>
            <span className={`${styles.accessBadge} ${isAdmin ? styles.adminBadge : styles.readOnlyBadge}`}><ShieldCheck aria-hidden="true" size={14} />{isAdmin ? "Administrator access" : "View only"}</span>
          </div>
        </header>
        {loading ? <ClinicProfileSkeleton showActions={isAdmin} /> : null}
        {!loading ? <section className={styles.loadError} role="alert"><Building2 aria-hidden="true" size={24} /><h2>Clinic profile unavailable</h2><p>{error ?? "The clinic profile could not be loaded."}</p><button className="secondaryAction" onClick={() => void loadProfile()} type="button">Try again</button></section> : null}
      </section>
    );
  }

  return (
    <section aria-labelledby="clinic-profile-title" className={`clinicContent ${styles.workspace}`}>
      <header className={styles.header}>
        <div>
          <p className="eyebrow">Clinic settings</p>
          <h1 id="clinic-profile-title"><Building2 aria-hidden="true" size={22} /> Clinic profile</h1>
          <p>Maintain the identity and operating defaults used across this clinic workspace.</p>
        </div>
        <div className={styles.headerBadges}>
          <span className={`${styles.accessBadge} ${hasActiveTrial ? styles.trialBadge : styles.noTrialBadge}`}><TimerReset aria-hidden="true" size={14} />{hasActiveTrial ? "Trial" : "No trial"}</span>
          <span className={`${styles.accessBadge} ${isAdmin ? styles.adminBadge : styles.readOnlyBadge}`}><ShieldCheck aria-hidden="true" size={14} />{isAdmin ? "Administrator access" : "View only"}</span>
        </div>
      </header>

      <form aria-busy={saving} className={styles.form} onSubmit={(event) => void save(event)}>
        <section aria-label="Clinic identity summary" className={styles.identitySummary}>
          <span aria-hidden="true" className={styles.avatar}>{clinicInitials(draft.displayName)}</span>
          <div className={styles.identityCopy}>
            <span>Workspace identity</span>
            <strong>{draft.displayName || "Unnamed clinic"}</strong>
            <small>{draft.legalName || "No legal name recorded"}</small>
          </div>
          <dl className={styles.summaryFacts}>
            <div><dt>Timezone</dt><dd>{draft.timezone || "—"}</dd></div>
            <div><dt>Currency</dt><dd>{draft.currency || "—"}</dd></div>
            <div><dt>Patient prefix</dt><dd>{draft.patientNumberPrefix || "—"}</dd></div>
          </dl>
        </section>

        {!isAdmin ? <div className={styles.permissionNotice}><ShieldCheck aria-hidden="true" size={17} /><div><strong>Administrator access required</strong><p>You can review these settings, but only a clinic administrator can change them.</p></div></div> : null}
        {error ? <div className={styles.errorBanner} role="alert"><strong>We could not save these changes.</strong><span>{error}</span></div> : null}

        <div className={styles.formGrid}>
          <section className={styles.card}>
            <header><span className={styles.cardIcon}><Building2 aria-hidden="true" size={17} /></span><div><h2>Identity &amp; contact</h2><p>Information shown throughout patient and clinic records.</p></div></header>
            <div className={styles.fields}>
              <label><span>Display name <em>*</em></span><input autoComplete="organization" disabled={fieldsDisabled} maxLength={160} onChange={(event) => setDraft({ ...draft, displayName: event.target.value })} placeholder="Clinic display name" required value={draft.displayName} /><small>The name staff see in the workspace.</small></label>
              <label><span>Legal name</span><input autoComplete="organization" disabled={fieldsDisabled} maxLength={200} onChange={(event) => setDraft({ ...draft, legalName: event.target.value })} placeholder="Registered legal name" value={optionalValue(draft.legalName)} /></label>
              <label><span><Phone aria-hidden="true" size={13} /> Phone</span><input autoComplete="tel" disabled={fieldsDisabled} maxLength={40} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} placeholder="+977 …" type="tel" value={optionalValue(draft.phone)} /></label>
              <label><span><Mail aria-hidden="true" size={13} /> Email</span><input autoComplete="email" disabled={fieldsDisabled} maxLength={254} onChange={(event) => setDraft({ ...draft, email: event.target.value })} placeholder="clinic@example.com" type="email" value={optionalValue(draft.email)} /></label>
              <label className={styles.wideField}><span><MapPin aria-hidden="true" size={13} /> Address</span><textarea autoComplete="street-address" disabled={fieldsDisabled} maxLength={500} onChange={(event) => setDraft({ ...draft, address: event.target.value })} placeholder="Clinic address" rows={3} value={optionalValue(draft.address)} /></label>
            </div>
          </section>

          <section className={styles.card}>
            <header><span className={styles.cardIcon}><Clock3 aria-hidden="true" size={17} /></span><div><h2>Workspace defaults</h2><p>Defaults used when creating clinic records and identifiers.</p></div></header>
            <div className={`${styles.fields} ${styles.defaultFields}`}>
              <label><span><Clock3 aria-hidden="true" size={13} /> Timezone <em>*</em></span><input disabled={fieldsDisabled} maxLength={80} onChange={(event) => setDraft({ ...draft, timezone: event.target.value })} placeholder="Asia/Kathmandu" required value={draft.timezone} /><small>Use an IANA timezone, such as Asia/Kathmandu.</small></label>
              <label><span><Banknote aria-hidden="true" size={13} /> Currency <em>*</em></span><input disabled={fieldsDisabled} inputMode="text" maxLength={3} minLength={3} onChange={(event) => setDraft({ ...draft, currency: event.target.value.toUpperCase() })} pattern="[A-Z]{3}" placeholder="NPR" required title="Enter a three-letter currency code, such as NPR." value={draft.currency} /><small>Three-letter code used for clinic amounts.</small></label>
              <label><span><Hash aria-hidden="true" size={13} /> Patient number prefix <em>*</em></span><input disabled={fieldsDisabled} maxLength={12} onChange={(event) => setDraft({ ...draft, patientNumberPrefix: event.target.value.toUpperCase() })} pattern="[A-Z0-9-]{1,12}" placeholder="PT" required title="Use uppercase letters, numbers, and hyphens only." value={draft.patientNumberPrefix} /><small>Creates identifiers such as {draft.patientNumberPrefix || "PT"}-0001.</small></label>
            </div>
            <div className={styles.defaultsNote}><ShieldCheck aria-hidden="true" size={16} /><p>Changes apply to new clinic activity. Existing patient record numbers are not renamed.</p></div>
          </section>
        </div>

        {isAdmin ? <footer className={styles.actions}><div><strong>{isDirty ? "Unsaved changes" : "All changes saved"}</strong><span>{isDirty ? "Review the fields, then save this profile." : "This profile matches the saved clinic configuration."}</span></div><div><button className={`secondaryAction ${styles.resetButton}`} disabled={!isDirty || saving} onClick={resetDraft} type="button"><RotateCcw aria-hidden="true" size={14} /> Reset</button><button className={`primaryAction ${styles.saveButton}`} disabled={!isDirty || saving} type="submit">{saving ? "Saving…" : "Save clinic profile"}</button></div></footer> : null}
      </form>
    </section>
  );
}
