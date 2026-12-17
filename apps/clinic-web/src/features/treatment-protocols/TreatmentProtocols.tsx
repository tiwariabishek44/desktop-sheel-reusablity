"use client";

import { treatmentProtocolsApi } from "@/features/treatment-protocols/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ClinicApiError } from "@/shared/api/httpClient";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import type { TreatmentProtocol, TreatmentProtocolInput } from "@/shell/session/types";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import { TreatmentProtocolsEditor } from "./internal/TreatmentProtocolsEditor";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

/** The legacy screen owns presentation only; this is the Worker/D1 adapter. */
export function TreatmentProtocols() {
  const { showSuccess } = useClinicSnackbar();
  const [protocols, setProtocols] = useState<TreatmentProtocol[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialLoading = loading && !hasLoaded;
  useClinicPageLoading("Treatment Protocols", initialLoading);

  const token = useCallback(async () => {
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Your clinic session has ended. Please sign in again.");
    return user.getIdToken();
  }, []);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setProtocols(await treatmentProtocolsApi.treatmentProtocols(await token())); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Treatment protocols could not be loaded."); }
    finally { setHasLoaded(true); setLoading(false); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  useClinicPageRefresh(useMemo(() => ({
    key: "treatment-protocols",
    label: "Treatment Protocols",
    refresh: load,
    successMessage: "Treatment Protocols are up to date.",
    busy: loading || saving,
    placement: "page-action" as const,
  }), [load, loading, saving]));

  const save = useCallback(async (input: TreatmentProtocolInput, protocolId?: string, rowVersion?: number) => {
    setSaving(true); setError(null);
    try {
      const saved = protocolId && rowVersion !== undefined
        ? await treatmentProtocolsApi.updateTreatmentProtocol(await token(), protocolId, { ...input, rowVersion })
        : await treatmentProtocolsApi.createTreatmentProtocol(await token(), input);
      await load();
      showSuccess(protocolId ? "Treatment protocol updated." : "Treatment protocol created.");
      return saved;
    } catch (cause) {
      const message = cause instanceof ClinicApiError ? cause.message : cause instanceof Error ? cause.message : "Treatment protocol could not be saved.";
      setError(message);
      throw new Error(message);
    } finally { setSaving(false); }
  }, [load, showSuccess, token]);

  return <TreatmentProtocolsEditor protocols={protocols} loading={initialLoading} saving={saving} error={error} onReload={() => void load()} onSave={save} />;
}
