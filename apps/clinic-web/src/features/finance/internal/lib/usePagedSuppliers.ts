"use client";

import { suppliersApi } from "@/features/finance/suppliers/api";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { ClinicSupplier, SupplierType, SupplierWriteInput } from "@/features/finance/suppliers/types";
import type { Supplier } from "@/features/finance/internal/lib/domain";

export interface PagedSuppliers {
  suppliers: Supplier[];
  loading: boolean;
  loadingMore: boolean;
  loadError: string | null;
  hasMore: boolean;
  loadedCount: number;
  reload: () => Promise<void>;
  loadMore: () => Promise<void>;
  patchSupplier: (id: string, patch: Partial<Supplier>) => void;
}

type SuppliersDirectory = PagedSuppliers & {
  addSupplier: (data: Omit<Supplier, "id">) => Promise<void>;
  updateSupplier: (id: string, patch: Partial<Omit<Supplier, "id">>) => Promise<void>;
};

const SuppliersDirectoryContext = createContext<SuppliersDirectory | null>(null);

function token(): Promise<string> {
  const user = clinicAuth.currentUser;
  if (!user) return Promise.reject(new Error("Your clinic login has expired. Sign in again."));
  return user.getIdToken();
}

function supplierFromApi(supplier: ClinicSupplier): Supplier {
  return {
    id: supplier.supplierId,
    name: supplier.name,
    supplierType: supplier.supplierType,
    contactPerson: supplier.contactPerson ?? "",
    phone: supplier.phone ?? "",
    email: supplier.email ?? "",
    address: supplier.address ?? "",
    openingBalance: supplier.openingBalanceAmount,
    openingAsOf: supplier.openingBalanceAsOf,
    active: supplier.active,
    isLab: supplier.supplierType === "lab" || supplier.supplierType === "both",
    currentBalance: supplier.currentDueAmount,
    rowVersion: supplier.rowVersion,
  };
}

function supplierToApi(supplier: Omit<Supplier, "id">): SupplierWriteInput {
  const supplierType: SupplierType = supplier.supplierType ?? (supplier.isLab ? "lab" : "goods");
  return {
    name: supplier.name.trim(),
    supplierType,
    contactPerson: supplier.contactPerson.trim() || null,
    phone: supplier.phone.trim() || null,
    email: supplier.email.trim() || null,
    address: supplier.address.trim() || null,
    openingBalanceAmount: supplier.openingBalance,
    openingBalanceAsOf: supplier.openingAsOf,
    active: supplier.active,
  };
}

export function SuppliersDirectoryProvider({ children }: { children: React.ReactNode }) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setSuppliers((await suppliersApi.listSuppliers(await token())).map(supplierFromApi));
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "The supplier directory could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const addSupplier = useCallback(async (data: Omit<Supplier, "id">) => {
    const saved = supplierFromApi(await suppliersApi.createSupplier(await token(), supplierToApi(data)));
    setSuppliers((current) => [...current, saved].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)));
  }, []);

  const updateSupplier = useCallback(async (supplierId: string, patch: Partial<Omit<Supplier, "id">>) => {
    const current = suppliers.find((supplier) => supplier.id === supplierId);
    if (!current || !current.rowVersion) throw new Error("This supplier is no longer current. Reload and try again.");
    const saved = supplierFromApi(await suppliersApi.updateSupplier(await token(), supplierId, {
      ...supplierToApi({ ...current, ...patch }),
      expectedRowVersion: current.rowVersion,
    }));
    setSuppliers((rows) => rows.map((supplier) => supplier.id === supplierId ? saved : supplier));
  }, [suppliers]);

  const directory = useMemo<SuppliersDirectory>(() => ({
    suppliers,
    loading,
    loadingMore: false,
    loadError,
    hasMore: false,
    loadedCount: suppliers.length,
    reload,
    loadMore: async () => {},
    patchSupplier: (id, patch) => setSuppliers((rows) => rows.map((supplier) => supplier.id === id ? { ...supplier, ...patch } : supplier)),
    addSupplier,
    updateSupplier,
  }), [addSupplier, loadError, loading, reload, suppliers, updateSupplier]);

  return createElement(SuppliersDirectoryContext.Provider, { value: directory }, children);
}

export function useSuppliersDirectory(): SuppliersDirectory {
  const value = useContext(SuppliersDirectoryContext);
  if (!value) throw new Error("The supplier workspace must be used within SuppliersDirectoryProvider.");
  return value;
}

export function usePagedSuppliers(): PagedSuppliers {
  const remoteDirectory = useContext(SuppliersDirectoryContext);
  if (remoteDirectory) return remoteDirectory;
  throw new Error("Suppliers must be rendered inside SuppliersDirectoryProvider.");
}
