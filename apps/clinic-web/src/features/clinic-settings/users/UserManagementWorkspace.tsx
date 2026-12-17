"use client";

import { clinicSettingsApi } from "@/features/clinic-settings/api";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, Mail, Pencil, ShieldCheck, UserCog, UserPlus, UserRoundCheck } from "lucide-react";
import { ClinicModal } from "@/shared/ui/ClinicModal";
import { ClinicDataTable } from "@/shared/ui/ClinicDataTable";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import type { ClinicUserAccount, ClinicUserCreate } from "@/features/clinic-settings/types";
import type { ClinicRole } from "@/shell/session/types";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import { cleanLoginNameInput, finalLoginName } from "./loginName";
import styles from "./UserManagementWorkspace.module.css";

const LOGIN_DOMAIN = "sphirontech.com";
type CreateForm = ClinicUserCreate & { confirmPassword: string };
type PasswordForm = { account: ClinicUserAccount; password: string; confirmPassword: string };
type EditForm = { account: ClinicUserAccount; displayName: string; role: "doctor" | "reception" };
const initialCreate: CreateForm = { displayName: "", loginName: "", role: "doctor", password: "", confirmPassword: "" };

export function UserManagementWorkspace({ role, currentUserId }: { role: ClinicRole; currentUserId: string }) {
  const [users, setUsers] = useState<ClinicUserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [create, setCreate] = useState<CreateForm | null>(null);
  const [edit, setEdit] = useState<EditForm | null>(null);
  const [passwordChange, setPasswordChange] = useState<PasswordForm | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { showSuccess } = useClinicSnackbar();
  useClinicPageLoading("User management", loading);

  const reload = useCallback(async () => {
    if (role !== "admin") { setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again to load clinic users.");
      setUsers(await clinicSettingsApi.clinicUsers(await user.getIdToken()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Clinic users could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [role]);
  useEffect(() => { void reload(); }, [reload]);

  async function createUser(event: FormEvent) {
    event.preventDefault();
    if (!create || busyId) return;
    if (create.password !== create.confirmPassword) { setDialogError("Passwords do not match."); return; }
    setBusyId("create");
    setDialogError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again before creating a user.");
      const loginName = finalLoginName(create.loginName);
      if (!loginName) { setDialogError("Enter a login name containing letters or numbers."); return; }
      const input: ClinicUserCreate = { displayName: create.displayName, loginName, role: create.role, password: create.password };
      const saved = await clinicSettingsApi.createClinicUser(await user.getIdToken(), input);
      setUsers((current) => [...current, saved]);
      setCreate(null);
      showSuccess(`Login created successfully for ${saved.username}.`);
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Clinic user could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggle(account: ClinicUserAccount) {
    if (busyId) return;
    setBusyId(account.clinicUserId);
    setError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again before updating a user.");
      const saved = await clinicSettingsApi.updateClinicUser(await user.getIdToken(), account.clinicUserId, {
        displayName: account.displayName,
        role: account.role === "reception" ? "reception" : "doctor",
        status: account.status === "enabled" ? "disabled" : "enabled",
        expectedRowVersion: account.rowVersion,
      });
      setUsers((current) => current.map((item) => item.clinicUserId === saved.clinicUserId ? saved : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Clinic user could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  async function editUser(event: FormEvent) {
    event.preventDefault();
    if (!edit || busyId) return;
    setBusyId(edit.account.clinicUserId);
    setDialogError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again before updating a user.");
      const saved = await clinicSettingsApi.updateClinicUser(await user.getIdToken(), edit.account.clinicUserId, {
        displayName: edit.displayName,
        role: edit.role,
        status: edit.account.status,
        expectedRowVersion: edit.account.rowVersion,
      });
      setUsers((current) => current.map((item) => item.clinicUserId === saved.clinicUserId ? saved : item));
      setEdit(null);
      showSuccess(`${saved.displayName}'s access was updated.`);
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Clinic user could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (!passwordChange || busyId) return;
    if (passwordChange.password !== passwordChange.confirmPassword) { setDialogError("Passwords do not match."); return; }
    setBusyId(passwordChange.account.clinicUserId);
    setDialogError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again before changing a password.");
      await clinicSettingsApi.changeClinicUserPassword(await user.getIdToken(), passwordChange.account.clinicUserId, { password: passwordChange.password });
      showSuccess(`Password changed successfully for ${passwordChange.account.username}.`);
      setPasswordChange(null);
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Password could not be changed.");
    } finally {
      setBusyId(null);
    }
  }

  return <section className={`clinicContent ${styles.workspace}`}>
    <header className={styles.header}><div><p className="eyebrow">Access management</p><h1><UserCog aria-hidden="true" size={22} /> User management</h1><p>Manage clinic login accounts. Staff profiles remain separate.</p></div>{role === "admin" ? <button className={`primaryAction ${styles.addButton}`} type="button" onClick={() => { setCreate(initialCreate); setDialogError(null); }}><UserPlus aria-hidden="true" size={15} /> Add user</button> : null}</header>
    {role !== "admin" ? <section className={styles.permission}><ShieldCheck aria-hidden="true" size={19} /><div><h2>Administrator access required</h2><p>Only a clinic administrator can create, enable, disable, or reset clinic login accounts.</p></div></section> : <>
      {error && users.length > 0 ? <p className={`${styles.alert} ${styles.error}`} role="alert">{error}</p> : null}
      <ClinicDataTable<ClinicUserAccount>
        rows={users}
        rowKey={(account) => account.clinicUserId}
        noun="users"
        minWidth={760}
        loading={loading}
        loadingLabel="Loading clinic login accounts…"
        error={!loading && users.length === 0 ? error : null}
        errorHint="Try refreshing the page or check the clinic connection."
        title={<div className={styles.panelTitle}><span className={styles.panelIcon}><UserRoundCheck aria-hidden="true" size={17} /></span><div><h2>Clinic login accounts</h2><p>Authentication access for doctors and reception users.</p></div></div>}
        action={<span className={styles.countBadge}>{loading ? "Loading…" : `${users.length} ${users.length === 1 ? "user" : "users"}`}</span>}
        empty={loading || error ? null : <div className={styles.emptyCell}>No clinic users found.</div>}
        columns={[
          { key: "name", header: "Name", sortable: true, value: (account) => account.displayName, render: (account) => <span className={styles.name}>{account.displayName}</span> },
          { key: "email", header: "Login email", sortable: true, value: (account) => account.username, render: (account) => <span className={styles.email}><Mail aria-hidden="true" size={13} />{account.username}</span> },
          { key: "role", header: "Role", sortable: true, value: (account) => account.role, render: (account) => <span className={styles.roleBadge}>{account.role}</span> },
          { key: "status", header: "Status", sortable: true, value: (account) => account.status, render: (account) => <span className={`${styles.statusBadge} ${account.status === "enabled" ? styles.enabled : styles.disabled}`}>{account.status}</span> },
          { key: "actions", header: "Actions", align: "right", render: (account) => account.role === "admin" ? <span>—</span> : <div className={styles.actions}><button className={`secondaryAction ${styles.actionButton}`} disabled={busyId !== null} type="button" onClick={() => { setEdit({ account, displayName: account.displayName, role: account.role as "doctor" | "reception" }); setDialogError(null); }}><Pencil aria-hidden="true" size={13} />Edit</button><button className={`secondaryAction ${styles.actionButton}`} disabled={busyId !== null || account.identityStatus !== "linked"} type="button" onClick={() => { setPasswordChange({ account, password: "", confirmPassword: "" }); setDialogError(null); }}><KeyRound aria-hidden="true" size={13} />Change password</button>{account.clinicUserId !== currentUserId ? <button className={`secondaryAction ${styles.actionButton}`} disabled={busyId !== null} type="button" onClick={() => void toggle(account)}>{account.status === "enabled" ? "Disable" : "Enable"}</button> : null}</div> },
        ]}
      />
    </>}
    {create ? <ClinicModal title="Add clinic user" description="Create a permanent doctor or reception login. Passwords are sent securely to Firebase Authentication and are never stored in Sajilo Dental SaaS." onClose={() => !busyId && setCreate(null)} closeDisabled={Boolean(busyId)} size="large"><form className="staffForm" onSubmit={(event) => void createUser(event)}><label>Display name<input required maxLength={160} value={create.displayName} onChange={(event) => setCreate({ ...create, displayName: event.target.value })} /></label><label>Username<div className={styles.loginField}><input required maxLength={64} autoComplete="off" value={create.loginName} onChange={(event) => setCreate({ ...create, loginName: cleanLoginNameInput(event.target.value) })} /><span>@{LOGIN_DOMAIN}</span></div><small className={styles.fieldHint}>Login email: {finalLoginName(create.loginName) || "username"}@{LOGIN_DOMAIN}</small></label><label>Role<select value={create.role} onChange={(event) => setCreate({ ...create, role: event.target.value as "doctor" | "reception" })}><option value="doctor">Doctor</option><option value="reception">Reception</option></select></label><label>Password<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={create.password} onChange={(event) => setCreate({ ...create, password: event.target.value })} /></label><label>Confirm password<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={create.confirmPassword} onChange={(event) => setCreate({ ...create, confirmPassword: event.target.value })} /></label>{dialogError ? <p className={styles.dialogError} role="alert">{dialogError}</p> : null}<div className="dialogActions"><button className="secondaryAction" type="button" disabled={Boolean(busyId)} onClick={() => setCreate(null)}>Cancel</button><button className="primaryAction" type="submit" disabled={Boolean(busyId)}>{busyId ? "Creating…" : "Create login"}</button></div></form></ClinicModal> : null}
    {edit ? <ClinicModal title="Edit clinic user" description={`Update the name and access role for ${edit.account.username}.`} onClose={() => !busyId && setEdit(null)} closeDisabled={Boolean(busyId)} size="small"><form className="staffForm" onSubmit={(event) => void editUser(event)}><label>Display name<input required maxLength={160} value={edit.displayName} onChange={(event) => setEdit({ ...edit, displayName: event.target.value })} /></label><label>Role<select value={edit.role} onChange={(event) => setEdit({ ...edit, role: event.target.value as "doctor" | "reception" })}><option value="doctor">Doctor</option><option value="reception">Reception</option></select></label>{dialogError ? <p className={styles.dialogError} role="alert">{dialogError}</p> : null}<div className="dialogActions"><button className="secondaryAction" type="button" disabled={Boolean(busyId)} onClick={() => setEdit(null)}>Cancel</button><button className="primaryAction" type="submit" disabled={Boolean(busyId)}>{busyId ? "Saving…" : "Save changes"}</button></div></form></ClinicModal> : null}
    {passwordChange ? <ClinicModal title="Change password" description={`Set a new permanent password for ${passwordChange.account.username}. No reset email will be sent.`} onClose={() => !busyId && setPasswordChange(null)} closeDisabled={Boolean(busyId)} size="small"><form className="staffForm" onSubmit={(event) => void changePassword(event)}><label>New password<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={passwordChange.password} onChange={(event) => setPasswordChange({ ...passwordChange, password: event.target.value })} /></label><label>Confirm new password<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={passwordChange.confirmPassword} onChange={(event) => setPasswordChange({ ...passwordChange, confirmPassword: event.target.value })} /></label>{dialogError ? <p className={styles.dialogError} role="alert">{dialogError}</p> : null}<div className="dialogActions"><button className="secondaryAction" type="button" disabled={Boolean(busyId)} onClick={() => setPasswordChange(null)}>Cancel</button><button className="primaryAction" type="submit" disabled={Boolean(busyId)}>{busyId ? "Changing…" : "Change password"}</button></div></form></ClinicModal> : null}
  </section>;
}
