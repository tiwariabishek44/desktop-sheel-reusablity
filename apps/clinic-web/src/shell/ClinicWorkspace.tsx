"use client";

import { signOut } from "firebase/auth";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { hasClinicCapability } from "@/shell/permissions";
import { sessionApi } from "@/features/auth/api";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import { isFinanceArea } from "@/features/finance";
import { ClinicModal } from "@/shared/ui/ClinicModal";
import { ClinicLoadingProvider, useClinicLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import { clinicWritesInFlight } from "@/shared/api/clinicWriteTracker";
import { ClinicApiError } from "@/shared/api/httpClient";
import { ClinicPageRefreshAction, ClinicPageRefreshProvider } from "@/shared/ui/ClinicPageRefresh";
import { ClinicNavigationGuardProvider, useClinicNavigationGuard } from "@/shell/navigation/ClinicNavigationGuard";
import { clinicTabForArea, type ClinicArea } from "@/shell/routing/clinicRouteState";
import { serializeClinicRoute } from "@/shell/routing/clinicRouteState";
import { useClinicRouteState } from "@/shell/routing/useClinicRouteState";
import { ClinicFeatureOutlet } from "./ClinicFeatureOutlet";
import { capabilityForArea, permittedClinicNavigation } from "./navigation";
import { useClinicSession } from "./session/useClinicSession";
import type { ClinicRole } from "./session/types";

function workspaceRoleName(role: ClinicRole): string {
  return role[0].toLocaleUpperCase() + role.slice(1);
}

function workspaceRoleError(cause: unknown): string {
  if (cause instanceof ClinicApiError) {
    if (cause.code === "invalid_workspace_pin") return "The Admin PIN is incorrect. Check it and try again.";
    if (cause.code === "workspace_pin_locked") return "Admin PIN entry is temporarily locked after too many attempts. Try again in 15 minutes.";
    if (cause.code === "clinic_access_denied") return "That workspace is not available for this clinic account.";
    if (cause.code === "workspace_role_conflict") return "Your clinic account changed. Refresh the workspace and try again.";
    return cause.message;
  }
  return "The workspace change could not be confirmed. Please try again.";
}

function ClinicWorkspaceShell() {
  const router = useRouter();
  const { requestNavigation } = useClinicNavigationGuard();
  const { route, navigate } = useClinicRouteState();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [workspaceTarget, setWorkspaceTarget] = useState<ClinicRole | null>(null);
  const [workspacePin, setWorkspacePin] = useState("");
  const [workspaceSwitchError, setWorkspaceSwitchError] = useState<string | null>(null);
  const [workspaceSwitchBusy, setWorkspaceSwitchBusy] = useState(false);
  const [workspaceGeneration, setWorkspaceGeneration] = useState(0);
  const [clinicLogoUrl, setClinicLogoUrl] = useState<string | null>(null);
  const { beginOperation } = useClinicLoading();
  const { showError, showSuccess } = useClinicSnackbar();
  const selectedArea = route.area;
  const routeRef = useRef(route);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  function navigateTo(area: string) {
    const clinicArea = area as ClinicArea;
    if (state.kind === "ready" && !hasClinicCapability(state.session, capabilityForArea(clinicArea))) {
      setOpenMenu(null);
      return;
    }
    if (area === selectedArea) {
      setOpenMenu(null);
      return;
    }
    setOpenMenu(null);
    requestNavigation(() => {
      navigate(clinicTabForArea(clinicArea));
    });
  }

  function openPatientRecord(patientId: string) {
    navigate("patients", { patientId });
  }

  function closePatientRecord() {
    navigate("patients");
  }

  const redirectToLogin = useCallback(() => {
    const destination = `/login?next=${encodeURIComponent(`/clinic?${serializeClinicRoute(routeRef.current).toString()}`)}`;
    // A Firebase persistence startup can leave the current route suspended in
    // privacy-focused browsers. A document navigation is reliable here where
    // a soft App Router replacement may never be committed.
    window.location.replace(destination);
  }, []);
  const { state, retry, refreshSession, updateClinicSummary } = useClinicSession(redirectToLogin);
  const readyTenantId = state.kind === "ready" ? state.session.clinic.tenantId : null;

  useEffect(() => {
    if (!readyTenantId) {
      setClinicLogoUrl(null);
      return;
    }

    let active = true;
    let loadedUrl: string | null = null;
    void (async () => {
      try {
        const user = clinicAuth.currentUser;
        if (!user) return;
        const objectUrl = await sessionApi.brandingLogo(await user.getIdToken());
        if (!active) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        loadedUrl = objectUrl;
        setClinicLogoUrl(objectUrl);
      } catch {
        if (active) setClinicLogoUrl(null);
      }
    })();

    return () => {
      active = false;
      if (loadedUrl) URL.revokeObjectURL(loadedUrl);
    };
  }, [readyTenantId]);

  async function leaveWorkspace() {
    if (signOutBusy) return;
    setSignOutBusy(true);
    setSignOutError(null);
    try {
      await signOut(clinicAuth);
      setSignOutOpen(false);
      router.replace("/login");
    } catch {
      setSignOutError("We could not sign you out. Please try again.");
    } finally {
      setSignOutBusy(false);
    }
  }

  function selectWorkspaceRole(role: ClinicRole) {
    setOpenMenu(null);
    if (clinicWritesInFlight() > 0) {
      showError("A clinic save is still in progress. Wait for it to finish, then switch roles.");
      return;
    }
    requestNavigation(() => {
      if (clinicWritesInFlight() > 0) {
        showError("A clinic save is still in progress. Wait for it to finish, then switch roles.");
        return;
      }
      setWorkspaceSwitchError(null);
      setWorkspacePin("");
      setWorkspaceTarget(role);
    });
  }

  async function confirmWorkspaceRoleSwitch() {
    const target = workspaceTarget;
    if (!target || workspaceSwitchBusy) return;
    if (clinicWritesInFlight() > 0) {
      setWorkspaceSwitchError("A clinic save is still in progress. Wait for it to finish, then switch roles.");
      return;
    }

    setWorkspaceSwitchBusy(true);
    setWorkspaceSwitchError(null);
    setWorkspaceTarget(null);
    setWorkspacePin("");
    const finishTransition = beginOperation("Workspace role", {
      title: "Switching workspace…",
      message: "Refreshing secure workspace access.",
    }, true);
    let roleRequestAccepted = false;

    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Your clinic session has ended. Sign in again.");
      await sessionApi.switchWorkspaceRole(await user.getIdToken(), target, target === "admin" ? workspacePin : undefined);
      roleRequestAccepted = true;
      const nextSession = await refreshSession("Switching workspace…");
      if (nextSession.clinicUser.role !== target) {
        throw new Error("The clinic service did not confirm the requested workspace.");
      }
      navigate("followups", {}, "replace");
      setWorkspaceGeneration((current) => current + 1);
      showSuccess(`${workspaceRoleName(target)} workspace is active.`);
    } catch (cause) {
      if (roleRequestAccepted) {
        showError("The role change was accepted, but the new workspace could not be confirmed. Retry opening the clinic workspace.");
      } else if (!(cause instanceof ClinicApiError) || cause.status >= 500) {
        try {
          const currentSession = await refreshSession("Checking workspace status…");
          if (currentSession.clinicUser.role === target) {
            navigate("followups", {}, "replace");
            setWorkspaceGeneration((current) => current + 1);
            showSuccess(`${workspaceRoleName(target)} workspace is active.`);
          } else {
            setWorkspaceTarget(target);
            setWorkspaceSwitchError(workspaceRoleError(cause));
          }
        } catch {
          showError("The switch request may have reached the clinic service, but its result could not be confirmed. Reopen the clinic workspace before continuing.");
        }
      } else {
        setWorkspaceTarget(target);
        setWorkspaceSwitchError(workspaceRoleError(cause));
      }
    } finally {
      setWorkspaceSwitchBusy(false);
      finishTransition();
    }
  }

  if (state.kind === "loading") {
    return (
      <main className="workspaceLoading">
        <span className="loadingDot" />
        <p>{state.message ?? "Opening your clinic workspace…"}</p>
      </main>
    );
  }

  if (state.kind === "error") {
    return (
      <main className="workspaceLoading">
        <section className="workspaceError" role="alert">
          <h1>We could not open this clinic.</h1>
          <p>{state.message}</p>
          <div className="workspaceErrorActions">
            <button className="primaryAction" type="button" onClick={retry}>Try again</button>
            <button className="secondaryAction" type="button" onClick={() => void leaveWorkspace()}>Sign out</button>
          </div>
        </section>
      </main>
    );
  }

  const { session } = state;
  const permittedNavigation = permittedClinicNavigation(session);
  const selectedAreaAllowed = hasClinicCapability(session, capabilityForArea(selectedArea));
  const alternateWorkspaceRoles = session.clinicUser.workspaceRoles.filter((role) => role !== session.clinicUser.role);
  return (
    <main className="clinicApp" onClick={() => setOpenMenu(null)}>
      <header className="clinicTopbar" onClick={(event) => event.stopPropagation()}>
        <div className="clinicTopbarMain">
          <div className="clinicBrand">
            <span className="clinicBrandLogoFrame">
              <Image
                alt={clinicLogoUrl ? `${session.clinic.displayName} logo` : "Sajilo Dental"}
                className="brandWordmark"
                fill
                priority
                sizes="160px"
                src={clinicLogoUrl ?? "/brand/sajilo-dental-logo-lockup-v1.png"}
                unoptimized={Boolean(clinicLogoUrl)}
                onError={() => setClinicLogoUrl(null)}
              />
            </span>
          </div>
          <nav className="clinicNavigation" aria-label="Clinic workspace">
            {permittedNavigation.filter((item) => !item.hidden).map((item) => {
              const lowerRow = item.label === "Staff" || item.label === "Treatment Protocols" || item.label === "Calendar";
              return <div className={`navigationGroup${lowerRow ? " navigationGroupLowerRow" : ""}`} key={item.label}>
                <button
                  aria-expanded={item.children ? openMenu === item.label : undefined}
                  className={`topNavItem ${selectedArea === item.label || item.children?.includes(selectedArea) || (item.label === "Finance" && isFinanceArea(selectedArea)) ? "active" : ""}`}
                  type="button"
                  onClick={() => {
                    if (item.children) {
                      setOpenMenu((open) => open === item.label ? null : item.label);
                      return;
                    }
                    navigateTo(item.label);
                  }}
                >
                  {item.label}
                  {item.children ? <span aria-hidden="true">⌄</span> : null}
                </button>
                {item.children && openMenu === item.label ? (
                  <div className="navigationMenu">
                    {item.children.map((child) => (
                      <button key={child} type="button" onClick={() => navigateTo(child)}>{child}</button>
                    ))}
                  </div>
                ) : null}
              </div>;
            })}
            {alternateWorkspaceRoles.length ? <div className={`workspaceRoleMenu${openMenu === "workspace-role" ? " clinicNavigationRoleOpen" : ""}`}>
              <button
                aria-controls="workspace-role-menu"
                aria-expanded={openMenu === "workspace-role"}
                aria-haspopup="menu"
                className="workspaceRoleTrigger"
                onClick={() => setOpenMenu(openMenu === "workspace-role" ? null : "workspace-role")}
                type="button"
              >
                Switch role
              </button>
              {openMenu === "workspace-role" ? <div className="workspaceRolePanel" id="workspace-role-menu" role="menu" aria-label="Available workspaces">
                <p>Current workspace: {workspaceRoleName(session.clinicUser.role)}</p>
                {alternateWorkspaceRoles.map((target) => <button key={target} role="menuitem" onClick={() => selectWorkspaceRole(target)} type="button">
                  Switch to {workspaceRoleName(target)}
                </button>)}
              </div> : null}
            </div> : null}
          </nav>
          <div className="profileMenu">
            <button
              aria-expanded={openMenu === "profile"}
              aria-haspopup="menu"
              className="userChip profileTrigger"
              type="button"
              onClick={() => setOpenMenu((open) => open === "profile" ? null : "profile")}
            >
              <span>{session.clinicUser.displayName.slice(0, 1).toUpperCase()}</span>
              <div><strong>{session.clinicUser.displayName}</strong><small>{session.clinic.displayName}</small></div>
              <i aria-hidden="true">⌄</i>
            </button>
            {openMenu === "profile" ? (
              <div className="profileDropdown" role="menu">
                <p>{session.clinic.displayName}</p>
                <button
                  className="profileNavigationAction"
                  role="menuitem"
                  type="button"
                  onClick={() => navigateTo("Clinic profile")}
                >
                  Clinic profile
                </button>
                {hasClinicCapability(session, "clinic_users.manage") ? <button
                  className="profileNavigationAction"
                  role="menuitem"
                  type="button"
                  onClick={() => navigateTo("User management")}
                >
                  User management
                </button> : null}
                <button
                  className="profileSignOutAction"
                  role="menuitem"
                  type="button"
                  onClick={() => { setOpenMenu(null); setSignOutError(null); setSignOutOpen(true); }}
                >
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>
      <section className="clinicWorkspaceCanvas" data-workspace={selectedArea} aria-label={`${selectedArea} workspace`}>
        <ClinicPageRefreshAction />
        <ClinicFeatureOutlet
          key={`${session.clinicUser.role}-${workspaceGeneration}`}
          allowed={selectedAreaAllowed}
          area={selectedArea}
          route={route}
          session={session}
          onClinicProfileSaved={updateClinicSummary}
          onNavigate={navigateTo}
          onOpenPatientRecord={openPatientRecord}
          onClosePatientRecord={closePatientRecord}
        />
        <ClinicPageRefreshAction placement="page-bottom" />
      </section>
      {workspaceTarget ? <ClinicModal
        closeDisabled={workspaceSwitchBusy}
        description="The clinic page will reopen with the new workspace permissions. Save unfinished work first; unsaved entries may be discarded."
        onClose={() => { setWorkspaceTarget(null); setWorkspacePin(""); setWorkspaceSwitchError(null); }}
        size="small"
        title={`Switch to the ${workspaceRoleName(workspaceTarget)} workspace?`}
        verticalAlign="center"
      >
        {workspaceSwitchError ? <p className="formError" role="alert">{workspaceSwitchError}</p> : null}
        {workspaceTarget === "admin" ? <label className="workspaceRolePinField">
          <span>Four-digit Admin PIN</span>
          <input
            aria-label="Four-digit Admin PIN"
            autoComplete="current-password"
            inputMode="numeric"
            maxLength={4}
            pattern="[0-9]{4}"
            type="password"
            value={workspacePin}
            onChange={(event) => setWorkspacePin(event.target.value.replace(/\D/g, "").slice(0, 4))}
          />
        </label> : null}
        <div className="workspaceRoleDialogActions">
          <button className="secondaryAction" disabled={workspaceSwitchBusy} onClick={() => { setWorkspaceTarget(null); setWorkspacePin(""); setWorkspaceSwitchError(null); }} type="button">Cancel</button>
          <button className="primaryAction" disabled={workspaceSwitchBusy || (workspaceTarget === "admin" && workspacePin.length !== 4)} onClick={() => void confirmWorkspaceRoleSwitch()} type="button">
            {workspaceSwitchBusy ? "Switching…" : "Switch workspace"}
          </button>
        </div>
      </ClinicModal> : null}
      {signOutOpen ? (
        <ClinicModal
          closeDisabled={signOutBusy}
          description={`You will need to sign in again to open ${session.clinic.displayName}.`}
          onClose={() => setSignOutOpen(false)}
          size="small"
          title="Sign out now?"
          verticalAlign="center"
        >
          {signOutError ? <p className="formError" role="alert">{signOutError}</p> : null}
          <div className="signOutDialogActions">
            <button className="secondaryAction" disabled={signOutBusy} onClick={() => setSignOutOpen(false)} type="button">Cancel</button>
            <button className="signOutConfirmAction" disabled={signOutBusy} onClick={() => void leaveWorkspace()} type="button">
              {signOutBusy ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </ClinicModal>
      ) : null}
    </main>
  );
}

export function ClinicWorkspace() {
  return (
    <ClinicLoadingProvider>
      <ClinicNavigationGuardProvider>
        <ClinicPageRefreshProvider>
          <ClinicWorkspaceShell />
        </ClinicPageRefreshProvider>
      </ClinicNavigationGuardProvider>
    </ClinicLoadingProvider>
  );
}
