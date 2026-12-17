"use client";

import { productsApi } from "@/features/finance/products/api";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { ClinicProduct, ProductCategory, ProductUnit, ProductWriteInput } from "@/features/finance/products/types";
import type { Product } from "@/features/finance/internal/lib/domain";

export interface PagedProducts { products: Product[]; loading: boolean; loadingMore: boolean; loadError: string | null; hasMore: boolean; loadedCount: number; reload: () => Promise<void>; loadMore: () => Promise<void>; patchProduct: (id: string, patch: Partial<Product>) => void; }

type ProductsDirectory = PagedProducts & {
  addProduct: (data: Omit<Product, "id">) => Promise<void>;
  updateProduct: (id: string, patch: Partial<Omit<Product, "id">>) => Promise<void>;
};

const categoriesToApi: Record<string, ProductCategory> = {
  Consumable: "consumable", Instrument: "instrument", PPE: "ppe", "Lab material": "lab_material", Office: "office", Other: "other",
};

const categoriesFromApi: Record<ProductCategory, string> = {
  consumable: "Consumable", instrument: "Instrument", ppe: "PPE", lab_material: "Lab material", office: "Office", other: "Other",
};

const ProductsDirectoryContext = createContext<ProductsDirectory | null>(null);

function token(): Promise<string> {
  const user = clinicAuth.currentUser;
  if (!user) return Promise.reject(new Error("Your clinic login has expired. Sign in again."));
  return user.getIdToken();
}

function productFromApi(product: ClinicProduct): Product {
  return {
    id: product.productId,
    name: product.name,
    category: categoriesFromApi[product.category],
    unit: product.unit,
    note: product.note ?? undefined,
    active: product.active,
    rowVersion: product.rowVersion,
  };
}

function productToApi(product: Omit<Product, "id">): ProductWriteInput {
  const category = categoriesToApi[product.category];
  if (!category) throw new Error("Choose a valid product category.");
  return {
    name: product.name.trim(),
    category,
    unit: product.unit as ProductUnit,
    note: product.note?.trim() || null,
    active: product.active,
  };
}

export function ProductsDirectoryProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setProducts((await productsApi.listProducts(await token())).map(productFromApi));
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "The product catalogue could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const addProduct = useCallback(async (data: Omit<Product, "id">) => {
    const saved = productFromApi(await productsApi.createProduct(await token(), productToApi(data)));
    setProducts((current) => [...current, saved].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)));
  }, []);

  const updateProduct = useCallback(async (productId: string, patch: Partial<Omit<Product, "id">>) => {
    const current = products.find((product) => product.id === productId);
    if (!current || !current.rowVersion) throw new Error("This product is no longer current. Reload and try again.");
    const saved = productFromApi(await productsApi.updateProduct(await token(), productId, {
      ...productToApi({ ...current, ...patch }),
      expectedRowVersion: current.rowVersion,
    }));
    setProducts((rows) => rows.map((product) => product.id === productId ? saved : product));
  }, [products]);

  const directory = useMemo<ProductsDirectory>(() => ({
    products,
    loading,
    loadingMore: false,
    loadError,
    hasMore: false,
    loadedCount: products.length,
    reload,
    loadMore: async () => {},
    patchProduct: (id, patch) => setProducts((rows) => rows.map((product) => product.id === id ? { ...product, ...patch } : product)),
    addProduct,
    updateProduct,
  }), [addProduct, loadError, loading, products, reload, updateProduct]);

  return createElement(ProductsDirectoryContext.Provider, { value: directory }, children);
}

export function useProductsDirectory(): ProductsDirectory {
  const value = useContext(ProductsDirectoryContext);
  if (!value) throw new Error("The product workspace must be used within ProductsDirectoryProvider.");
  return value;
}

export function usePagedProducts(): PagedProducts {
  const remoteDirectory = useContext(ProductsDirectoryContext);
  if (remoteDirectory) return remoteDirectory;
  throw new Error("Products must be rendered inside ProductsDirectoryProvider.");
}
