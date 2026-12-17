"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { patientsApi } from "@/features/patients/api";
import type { PatientDirectoryCohort, PatientDirectoryCounts, PatientSummary } from "@/features/patients/types";
import { ClinicApiError } from "@/shared/api/httpClient";
import { todayBSMonth } from "@/shared/dates/bikramSambat";
import { patientDirectoryCounts, patientDirectoryMonthRange, patientDirectoryRequest } from "@/features/patients/patientDirectory";

export type PatientDirectoryCriteria = { query: string; cohort: PatientDirectoryCohort; month: string };

const EMPTY_COUNTS: PatientDirectoryCounts = { all: 0, new: 0, regular: 0 };

export function useServerPatientDirectory(user: User | null, pageSize = 10) {
  const [criteria, setCriteriaState] = useState<PatientDirectoryCriteria>({ query: "", cohort: "all", month: todayBSMonth() });
  const [cursorStack, setCursorStack] = useState<Array<string | null>>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<PatientDirectoryCounts>(EMPTY_COUNTS);
  const [loading, setLoading] = useState(Boolean(user));
  const [error, setError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const requestVersion = useRef(0);
  const reloadWaiters = useRef<Array<{ resolve: () => void; reject: (cause: Error) => void }>>([]);

  const setCriteria = useCallback((next: PatientDirectoryCriteria) => {
    setCriteriaState((current) => current.query === next.query && current.cohort === next.cohort && current.month === next.month ? current : next);
    setCursorStack([null]);
    setPageIndex(0);
  }, []);

  const reload = useCallback(() => new Promise<void>((resolve, reject) => {
    reloadWaiters.current.push({ resolve, reject });
    setReloadVersion((value) => value + 1);
  }), []);
  const range = useMemo(() => patientDirectoryMonthRange(criteria.month), [criteria.month]);

  useEffect(() => {
    const version = ++requestVersion.current;
    if (!user) {
      const sessionError = new Error("Sign in again to load the patient directory.");
      setPatients([]); setTotal(0); setCounts(EMPTY_COUNTS); setNextCursor(null);
      setError(sessionError.message); setLoading(false);
      reloadWaiters.current.splice(0).forEach((waiter) => waiter.reject(sessionError));
      return;
    }
    setLoading(true); setError(null);
    void (async () => {
      try {
        const page = await patientsApi.searchPatients(await user.getIdToken(), patientDirectoryRequest({
          query: criteria.query,
          cohort: criteria.cohort,
          cursor: cursorStack[pageIndex] ?? undefined,
          limit: pageSize,
        }, range));
        if (version !== requestVersion.current) return;
        setPatients(page.patients); setNextCursor(page.nextCursor); setTotal(page.total); setCounts(patientDirectoryCounts(page.counts, page.total, criteria.cohort));
        reloadWaiters.current.splice(0).forEach((waiter) => waiter.resolve());
      } catch (cause) {
        if (version !== requestVersion.current) return;
        const requestError = new Error(cause instanceof ClinicApiError ? cause.message : "The patient directory could not be loaded. Refresh the page and try again.");
        setError(requestError.message);
        reloadWaiters.current.splice(0).forEach((waiter) => waiter.reject(requestError));
      } finally {
        if (version === requestVersion.current) setLoading(false);
      }
    })();
  }, [criteria, cursorStack, pageIndex, pageSize, range, reloadVersion, user]);

  const next = useCallback(() => {
    if (!nextCursor) return;
    setCursorStack((current) => [...current.slice(0, pageIndex + 1), nextCursor]);
    setPageIndex((value) => value + 1);
  }, [nextCursor, pageIndex]);
  const previous = useCallback(() => setPageIndex((value) => Math.max(0, value - 1)), []);

  const goToPage = useCallback((pageNumber: number) => {
    const targetIndex = pageNumber - 1;
    if (targetIndex < 0) return;
    if (targetIndex < cursorStack.length) {
      setPageIndex(targetIndex);
      return;
    }
    if (targetIndex === pageIndex + 1 && nextCursor) {
      setCursorStack((current) => [...current.slice(0, pageIndex + 1), nextCursor]);
      setPageIndex(targetIndex);
    }
  }, [cursorStack.length, nextCursor, pageIndex]);

  return { patients, total, counts, loading, error, criteria, setCriteria, reload, pageIndex, pageSize, knownPageCount: cursorStack.length, hasPrevious: pageIndex > 0, hasNext: Boolean(nextCursor), next, previous, goToPage };
}
