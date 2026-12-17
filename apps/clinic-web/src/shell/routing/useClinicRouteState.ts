"use client";

import { useCallback, useEffect, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  clinicTabForArea,
  parseClinicRoute,
  patchClinicRoute,
  routeForTab,
  serializeClinicRoute,
  type ClinicArea,
  type ClinicDetailParam,
  type ClinicRouteParam,
  type ClinicRouteParams,
  type ClinicRouteState,
  type ClinicTab,
} from "@/shell/routing/clinicRouteState";

type NavigationMode = "push" | "replace";
type RoutePatch = Partial<Record<ClinicRouteParam, string | null | undefined>>;

function href(pathname: string, route: ClinicRouteState): string {
  return `${pathname}?${serializeClinicRoute(route).toString()}`;
}

/** The only clinic query writer. It keeps browser history and query cleanup consistent across modules. */
export function useClinicRouteState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const route = useMemo(() => parseClinicRoute(new URLSearchParams(searchParams.toString())), [searchParams]);

  useEffect(() => {
    if (!route.wasCanonical) router.replace(href(pathname, route), { scroll: false });
  }, [pathname, route, router]);

  const navigate = useCallback((tab: ClinicTab, params?: ClinicRouteParams, mode: NavigationMode = "push") => {
    const destination = routeForTab(tab, params);
    // Every workspace destination starts at the top. Carrying the scroll
    // offset between Lab pages can hide the new page header and make the
    // content appear vertically shifted.
    router[mode](href(pathname, destination), { scroll: true });
  }, [pathname, router]);

  const navigateArea = useCallback((area: ClinicArea, mode: NavigationMode = "push") => {
    navigate(clinicTabForArea(area), {}, mode);
  }, [navigate]);

  const patch = useCallback((changes: RoutePatch, mode: NavigationMode = "replace") => {
    const destination = patchClinicRoute(route, changes);
    router[mode](href(pathname, destination), { scroll: false });
  }, [pathname, route, router]);

  const openDetail = useCallback((param: ClinicDetailParam, id: string, mode: NavigationMode = "push") => {
    patch({ [param]: id }, mode);
  }, [patch]);

  const closeDetail = useCallback((param: ClinicDetailParam, mode: NavigationMode = "push") => {
    patch({ [param]: null }, mode);
  }, [patch]);

  return { route, navigate, navigateArea, patch, openDetail, closeDetail };
}
