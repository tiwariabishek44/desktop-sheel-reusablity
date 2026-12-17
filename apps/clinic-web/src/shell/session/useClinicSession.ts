"use client";

import { onAuthStateChanged, signOut } from "firebase/auth";
import { useCallback, useEffect, useRef, useState } from "react";
import { sessionApi } from "@/features/auth/api";
import { clinicAuth, clinicAuthReady } from "@/shared/auth/firebaseClient";
import { ClinicApiError } from "@/shared/api/httpClient";
import type { ClinicSession } from "./types";

export type ClinicSessionState =
  | { kind: "loading"; message?: string }
  | { kind: "ready"; session: ClinicSession }
  | { kind: "error"; message: string };

function withTimeout<T>(promise: Promise<T>, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(message)), 8_000);
    promise.then(
      (value) => { clearTimeout(timeout); resolve(value); },
      (cause) => { clearTimeout(timeout); reject(cause); },
    );
  });
}

function after(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function useClinicSession(onUnauthenticated: () => void) {
  const [state, setState] = useState<ClinicSessionState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const onUnauthenticatedRef = useRef(onUnauthenticated);

  useEffect(() => {
    onUnauthenticatedRef.current = onUnauthenticated;
  }, [onUnauthenticated]);

  useEffect(() => {
    let active = true;
    let authStateReceived = false;
    const authStartupTimeout = setTimeout(() => {
      if (active && !authStateReceived) onUnauthenticatedRef.current();
    }, 6_000);
    let unsubscribe: () => void = () => {};

    // Some privacy configurations leave Firebase persistence pending instead of
    // rejecting it.  Auth can still work with its in-memory fallback, so do not
    // strand the whole workspace on its opening screen while persistence waits.
    void Promise.race([clinicAuthReady, after(2_000)]).then(() => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(clinicAuth, async (user) => {
        authStateReceived = true;
        clearTimeout(authStartupTimeout);
        if (!user) {
          onUnauthenticatedRef.current();
          return;
        }
        setState({ kind: "loading" });
        try {
          const idToken = await withTimeout(user.getIdToken(), "We could not confirm your clinic session. Try opening the workspace again.");
          const session = await withTimeout(sessionApi.session(idToken), "Your clinic took longer than expected to open. Your session is still safe.");
          if (active) setState({ kind: "ready", session });
        } catch (cause) {
          if (!active) return;
          if (cause instanceof ClinicApiError && cause.status === 401) {
            await signOut(clinicAuth);
            onUnauthenticatedRef.current();
            return;
          }
          setState({ kind: "error", message: cause instanceof Error ? cause.message : "The clinic workspace could not be opened." });
        }
      });
    });

    return () => {
      active = false;
      clearTimeout(authStartupTimeout);
      unsubscribe();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((current) => current + 1);
  }, []);

  const refreshSession = useCallback(async (loadingMessage = "Opening your clinic workspace…") => {
    const user = clinicAuth.currentUser;
    if (!user) {
      onUnauthenticatedRef.current();
      throw new Error("Your clinic session has ended. Sign in again.");
    }
    setState({ kind: "loading", message: loadingMessage });
    try {
      const idToken = await withTimeout(user.getIdToken(), "We could not confirm your clinic session. Try opening the workspace again.");
      const session = await withTimeout(sessionApi.session(idToken), "Your clinic took longer than expected to open. Your session is still safe.");
      setState({ kind: "ready", session });
      return session;
    } catch (cause) {
      if (cause instanceof ClinicApiError && cause.status === 401) {
        await signOut(clinicAuth);
        onUnauthenticatedRef.current();
      }
      const message = cause instanceof Error ? cause.message : "The clinic workspace could not be opened.";
      setState({ kind: "error", message });
      throw cause;
    }
  }, []);

  const updateClinicSummary = useCallback((profile: { displayName: string; timezone: string; currency: string }) => {
    setState((current) => current.kind === "ready"
      ? { ...current, session: { ...current.session, clinic: { ...current.session.clinic, ...profile } } }
      : current);
  }, []);

  return { state, retry, refreshSession, updateClinicSummary };
}
