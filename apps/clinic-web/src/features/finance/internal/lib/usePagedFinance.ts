"use client";

import { expensesApi } from "@/features/finance/expenses/api";
import { purchasesApi } from "@/features/finance/purchases/api";
import { supplierPaymentsApi } from "@/features/finance/suppliers/paymentsApi";
import { payrollApi } from "@/features/finance/payroll/api";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { ClinicOperatingExpense, OperatingExpenseCategory, OperatingExpensePaymentMethod, OperatingExpenseWriteInput } from "@/features/finance/expenses/types";
import type { ClinicPurchase, PurchaseWriteInput } from "@/features/finance/purchases/types";
import type { ClinicSupplierPayment, SupplierPaymentMethod, SupplierPaymentWriteInput } from "@/features/finance/suppliers/paymentTypes";
import type { ClinicSalaryPayout, SalaryPaymentMethod, SalaryPayoutWriteInput } from "@/features/finance/payroll/types";
import type { ExpenseEntry, NewExpenseEntry, Purchase, SupplierPayment } from "@/features/finance/internal/lib/domain";

export interface PagedFinanceDirectory<T extends { id: string }> { items: T[]; loading: boolean; loadingMore: boolean; loadError: string | null; hasMore: boolean; loadedCount: number; reload: () => Promise<void>; loadMore: () => Promise<void>; }

const categoriesFromApi: Record<OperatingExpenseCategory, string> = {
  rent: "Rent", utilities: "Utilities", marketing: "Marketing", maintenance: "Maintenance", equipment: "Equipment", taxes_fees: "Taxes & fees", other: "Other",
};
const categoriesToApi: Record<string, OperatingExpenseCategory> = {
  Rent: "rent", Utilities: "utilities", Marketing: "marketing", Maintenance: "maintenance", Equipment: "equipment", "Taxes & fees": "taxes_fees", Other: "other",
};
const methodsFromApi: Record<OperatingExpensePaymentMethod, string> = {
  cash: "Cash", eSewa: "eSewa", Khalti: "Khalti", card: "Card", bank_transfer: "Bank transfer", cheque: "Cheque",
};
const methodsToApi: Record<string, OperatingExpensePaymentMethod> = {
  Cash: "cash", eSewa: "eSewa", Khalti: "Khalti", Card: "card", "Bank transfer": "bank_transfer", Cheque: "cheque",
};

type OperatingExpenseDirectory = PagedFinanceDirectory<ExpenseEntry> & {
  addExpense: (entry: NewExpenseEntry) => Promise<void>;
  voidExpense: (expenseId: string, reason: string) => Promise<void>;
  correctExpense: (expenseId: string, entry: NewExpenseEntry, reason: string) => Promise<void>;
};

const OperatingExpenseDirectoryContext = createContext<OperatingExpenseDirectory | null>(null);

function token(): Promise<string> {
  const user = clinicAuth.currentUser;
  if (!user) return Promise.reject(new Error("Your clinic login has expired. Sign in again."));
  return user.getIdToken();
}

function expenseFromApi(expense: ClinicOperatingExpense): ExpenseEntry {
  return {
    id: expense.operatingExpenseId,
    recordedAt: expense.createdAt,
    date: expense.expenseDate,
    type: "expense",
    category: categoriesFromApi[expense.category],
    amount: expense.amount,
    payee: expense.payee ?? undefined,
    method: methodsFromApi[expense.paymentMethod],
    paymentReference: expense.paymentReference ?? undefined,
    note: expense.note ?? undefined,
    voidedAt: expense.voidedAt ?? undefined,
    voidReason: expense.voidReason ?? undefined,
  };
}

function expenseToApi(entry: NewExpenseEntry): OperatingExpenseWriteInput {
  if (entry.type !== "expense") throw new Error("Only direct clinic expenses can be recorded in General Expenses.");
  const category = categoriesToApi[entry.category];
  if (!category) throw new Error("Choose a valid expense category.");
  const paymentMethod = entry.method ? methodsToApi[entry.method] : undefined;
  if (!paymentMethod) throw new Error("Choose a valid payment method.");
  return {
    expenseDate: entry.date,
    category,
    amount: entry.amount,
    payee: entry.payee?.trim() || null,
    paymentMethod,
    paymentReference: entry.paymentReference?.trim() || null,
    note: entry.note?.trim() || null,
  };
}

export function OperatingExpenseDirectoryProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ExpenseEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems((await expensesApi.listOperatingExpenses(await token())).map(expenseFromApi));
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "The expense records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const addExpense = useCallback(async (entry: NewExpenseEntry) => {
    const saved = expenseFromApi(await expensesApi.createOperatingExpense(await token(), expenseToApi(entry)));
    setItems((current) => [saved, ...current].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)));
  }, []);

  const voidExpense = useCallback(async (expenseId: string, reason: string) => {
    await expensesApi.voidOperatingExpense(await token(), expenseId, reason);
    setItems((current) => current.filter((entry) => entry.id !== expenseId));
  }, []);

  const correctExpense = useCallback(async (expenseId: string, entry: NewExpenseEntry, reason: string) => {
    const saved = expenseFromApi(await expensesApi.correctOperatingExpense(await token(), expenseId, expenseToApi(entry), reason));
    setItems((current) => [saved, ...current.filter((existing) => existing.id !== expenseId)].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)));
  }, []);

  const value = useMemo<OperatingExpenseDirectory>(() => ({
    items, loading, loadingMore: false, loadError, hasMore: false, loadedCount: items.length,
    reload, loadMore: async () => {}, addExpense, voidExpense, correctExpense,
  }), [addExpense, correctExpense, items, loadError, loading, reload, voidExpense]);

  return createElement(OperatingExpenseDirectoryContext.Provider, { value }, children);
}

export function useOperatingExpenseDirectory(): OperatingExpenseDirectory {
  const value = useContext(OperatingExpenseDirectoryContext);
  if (!value) throw new Error("The expense workspace must be used within OperatingExpenseDirectoryProvider.");
  return value;
}

export function usePagedExpenses(): PagedFinanceDirectory<ExpenseEntry> {
  const remoteDirectory = useContext(OperatingExpenseDirectoryContext);
  if (!remoteDirectory) throw new Error("Expenses must be rendered inside OperatingExpenseDirectoryProvider.");
  return remoteDirectory;
}

type PurchaseDirectory = PagedFinanceDirectory<Purchase> & {
  addPurchase: (purchase: Omit<Purchase, "id">) => Promise<void>;
  voidPurchase: (purchaseId: string, reason: string) => Promise<void>;
  correctPurchase: (purchaseId: string, purchase: Omit<Purchase, "id">, reason: string) => Promise<void>;
};

const PurchaseDirectoryContext = createContext<PurchaseDirectory | null>(null);

function purchaseFromApi(purchase: ClinicPurchase): Purchase {
  return {
    id: purchase.purchaseId,
    supplierId: purchase.supplierId,
    supplierName: purchase.supplierName,
    date: purchase.purchaseDate,
    invoiceNo: purchase.invoiceNumber ?? undefined,
    lines: purchase.lines.map((line) => ({ productId: line.productId ?? "", productName: line.itemName, quantity: line.quantity, unit: line.unit ?? undefined, rate: line.rate, amount: line.amount, note: line.note ?? undefined })),
    totalAmount: purchase.totalAmount,
    discount: purchase.discountAmount || undefined,
    note: purchase.note ?? undefined,
    kind: purchase.purchaseType,
    recordedAt: purchase.recordedAt,
    correctsPurchaseId: purchase.correctsPurchaseId ?? undefined,
    voidedAt: purchase.voidedAt ?? undefined,
    voidReason: purchase.voidReason ?? undefined,
  };
}

function purchaseToApi(purchase: Omit<Purchase, "id">): PurchaseWriteInput {
  if (!purchase.supplierId) throw new Error("Choose a registered supplier.");
  const purchaseType = purchase.kind ?? "product";
  return {
    supplierId: purchase.supplierId,
    purchaseDate: purchase.date,
    invoiceNumber: purchase.invoiceNo?.trim() || null,
    purchaseType,
    lines: purchase.lines.map((line) => ({
      productId: line.productId || null,
      itemName: line.productName.trim(),
      quantity: line.quantity,
      unit: line.unit?.trim() || null,
      rate: line.rate ?? 0,
      note: line.note?.trim() || null,
    })),
    discountAmount: purchase.discount ?? 0,
    note: purchase.note?.trim() || null,
  };
}

export function PurchaseDirectoryProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true); setLoadError(null);
    try { setItems((await purchasesApi.listPurchases(await token())).map(purchaseFromApi)); }
    catch (cause) { setLoadError(cause instanceof Error ? cause.message : "The purchase invoices could not be loaded."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const addPurchase = useCallback(async (purchase: Omit<Purchase, "id">) => {
    const saved = purchaseFromApi(await purchasesApi.createPurchase(await token(), purchaseToApi(purchase)));
    setItems((current) => [saved, ...current].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)));
  }, []);

  const voidPurchase = useCallback(async (purchaseId: string, reason: string) => {
    await purchasesApi.voidPurchase(await token(), purchaseId, reason);
    setItems((current) => current.filter((purchase) => purchase.id !== purchaseId));
  }, []);

  const correctPurchase = useCallback(async (purchaseId: string, purchase: Omit<Purchase, "id">, reason: string) => {
    const saved = purchaseFromApi(await purchasesApi.correctPurchase(await token(), purchaseId, purchaseToApi(purchase), reason));
    setItems((current) => [saved, ...current.filter((existing) => existing.id !== purchaseId)].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)));
  }, []);

  const value = useMemo<PurchaseDirectory>(() => ({ items, loading, loadingMore: false, loadError, hasMore: false, loadedCount: items.length, reload, loadMore: async () => {}, addPurchase, voidPurchase, correctPurchase }), [addPurchase, correctPurchase, items, loadError, loading, reload, voidPurchase]);
  return createElement(PurchaseDirectoryContext.Provider, { value }, children);
}

export function usePurchaseDirectory(): PurchaseDirectory {
  const value = useContext(PurchaseDirectoryContext);
  if (!value) throw new Error("The purchase workspace must be used within PurchaseDirectoryProvider.");
  return value;
}

export function usePagedPurchases(): PagedFinanceDirectory<Purchase> {
  const remoteDirectory = useContext(PurchaseDirectoryContext);
  if (!remoteDirectory) throw new Error("Purchases must be rendered inside PurchaseDirectoryProvider.");
  return remoteDirectory;
}
type SupplierPaymentDirectory = PagedFinanceDirectory<SupplierPayment> & {
  addPayment: (payment: Omit<SupplierPayment, "id">) => Promise<void>;
  voidPayment: (paymentId: string, reason: string) => Promise<void>;
  correctPayment: (paymentId: string, payment: Omit<SupplierPayment, "id">, reason: string) => Promise<void>;
};

const SupplierPaymentDirectoryContext = createContext<SupplierPaymentDirectory | null>(null);
const paymentMethodsToApi: Record<string, SupplierPaymentMethod> = {
  Cash: "cash", eSewa: "eSewa", Khalti: "Khalti", Card: "card", "Bank transfer": "bank_transfer", Cheque: "cheque",
};
const paymentMethodsFromApi: Record<SupplierPaymentMethod, string> = {
  cash: "Cash", eSewa: "eSewa", Khalti: "Khalti", card: "Card", bank_transfer: "Bank transfer", cheque: "Cheque",
};
function supplierPaymentFromApi(payment: ClinicSupplierPayment): SupplierPayment {
  return { id: payment.supplierPaymentId, supplierId: payment.supplierId, supplierName: payment.supplierName, date: payment.paymentDate, amount: payment.amount, method: paymentMethodsFromApi[payment.paymentMethod], reference: payment.paymentReference ?? undefined, purchaseId: payment.purchaseId ?? undefined, paymentScope: payment.paymentScope, note: payment.note ?? undefined, recordedAt: payment.recordedAt, voidedAt: payment.voidedAt ?? undefined, voidReason: payment.voidReason ?? undefined };
}
function supplierPaymentToApi(payment: Omit<SupplierPayment, "id">): SupplierPaymentWriteInput {
  const paymentMethod = paymentMethodsToApi[payment.method];
  if (!paymentMethod) throw new Error("Choose a valid payment method.");
  return { supplierId: payment.supplierId, paymentDate: payment.date, amount: payment.amount, paymentMethod, paymentReference: payment.reference?.trim() || null, purchaseId: payment.purchaseId ?? null, paymentScope: payment.paymentScope ?? "general", note: payment.note?.trim() || null };
}
export function SupplierPaymentDirectoryProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<SupplierPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setLoading(true); setLoadError(null);
    try { setItems((await supplierPaymentsApi.listSupplierPayments(await token())).map(supplierPaymentFromApi)); }
    catch (cause) { setLoadError(cause instanceof Error ? cause.message : "The supplier payments could not be loaded."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  const addPayment = useCallback(async (payment: Omit<SupplierPayment, "id">) => {
    const saved = supplierPaymentFromApi(await supplierPaymentsApi.createSupplierPayment(await token(), supplierPaymentToApi(payment)));
    setItems((current) => [saved, ...current].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)));
  }, []);
  const voidPayment = useCallback(async (paymentId: string, reason: string) => {
    await supplierPaymentsApi.voidSupplierPayment(await token(), paymentId, reason);
    setItems((current) => current.filter((payment) => payment.id !== paymentId));
  }, []);
  const correctPayment = useCallback(async (paymentId: string, payment: Omit<SupplierPayment, "id">, reason: string) => {
    const saved = supplierPaymentFromApi(await supplierPaymentsApi.correctSupplierPayment(await token(), paymentId, supplierPaymentToApi(payment), reason));
    setItems((current) => [saved, ...current.filter((existing) => existing.id !== paymentId)].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)));
  }, []);
  const value = useMemo<SupplierPaymentDirectory>(() => ({ items, loading, loadingMore: false, loadError, hasMore: false, loadedCount: items.length, reload, loadMore: async () => {}, addPayment, voidPayment, correctPayment }), [addPayment, correctPayment, items, loadError, loading, reload, voidPayment]);
  return createElement(SupplierPaymentDirectoryContext.Provider, { value }, children);
}
export function useSupplierPaymentDirectory(): SupplierPaymentDirectory {
  const value = useContext(SupplierPaymentDirectoryContext);
  if (!value) throw new Error("The supplier payment workspace must be used within SupplierPaymentDirectoryProvider.");
  return value;
}
export function usePagedSupplierPayments(): PagedFinanceDirectory<SupplierPayment> {
  const remoteDirectory = useContext(SupplierPaymentDirectoryContext);
  if (!remoteDirectory) throw new Error("Supplier payments must be rendered inside SupplierPaymentDirectoryProvider.");
  return remoteDirectory;
}

type SalaryDirectory = PagedFinanceDirectory<ExpenseEntry> & { addPayout: (entry: NewExpenseEntry) => Promise<void>; voidPayout: (id: string, reason: string) => Promise<void>; correctPayout: (id: string, entry: NewExpenseEntry, reason: string) => Promise<void>; };
const SalaryDirectoryContext = createContext<SalaryDirectory | null>(null);
const salaryMethodFromApi: Record<SalaryPaymentMethod, string> = { cash: "Cash", bank_transfer: "Bank transfer", other: "Other" };
const salaryMethodToApi: Record<string, SalaryPaymentMethod> = { Cash: "cash", "Bank transfer": "bank_transfer", Other: "other" };
function salaryFromApi(payout: ClinicSalaryPayout): ExpenseEntry { return { id: payout.salaryPayoutId, recordedAt: payout.createdAt, date: payout.paidOn, type: "salary", category: "Salaries", amount: payout.amount, staffId: payout.staffId, staffName: payout.staffName, month: payout.payPeriod, payoutType: payout.payoutType, base: payout.baseAmount, allowance: payout.bonusAmount, method: salaryMethodFromApi[payout.paymentMethod], paymentReference: payout.paymentReference ?? undefined, note: payout.note ?? undefined, voidedAt: payout.voidedAt ?? undefined, voidReason: payout.voidReason ?? undefined }; }
function salaryToApi(entry: NewExpenseEntry): SalaryPayoutWriteInput { const method=salaryMethodToApi[entry.method ?? ""]; if(entry.type!=="salary"||!entry.staffId||!entry.month||entry.base===undefined||entry.allowance===undefined||!method)throw new Error("Complete the salary payout details."); return {staffId:entry.staffId,payPeriod:entry.month,payoutType:entry.payoutType ?? "salary",baseAmount:entry.base,bonusAmount:entry.allowance,paidOn:entry.date,paymentMethod:method,paymentReference:entry.paymentReference?.trim()||null,note:entry.note?.trim()||null}; }
export function SalaryDirectoryProvider({ children }: { children: React.ReactNode }) { const [items,setItems]=useState<ExpenseEntry[]>([]),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState<string|null>(null);const reload=useCallback(async()=>{setLoading(true);setLoadError(null);try{setItems((await payrollApi.listSalaryPayouts(await token())).map(salaryFromApi));}catch(cause){setLoadError(cause instanceof Error?cause.message:"Salary payouts could not be loaded.");}finally{setLoading(false);}},[]);useEffect(()=>{void reload();},[reload]);const addPayout=useCallback(async(entry:NewExpenseEntry)=>{const saved=salaryFromApi(await payrollApi.createSalaryPayout(await token(),salaryToApi(entry)));setItems(current=>[saved,...current].sort((a,b)=>b.date.localeCompare(a.date)||b.recordedAt.localeCompare(a.recordedAt)));},[]);const voidPayout=useCallback(async(id:string,reason:string)=>{await payrollApi.voidSalaryPayout(await token(),id,reason);setItems(current=>current.filter(entry=>entry.id!==id));},[]);const correctPayout=useCallback(async(id:string,entry:NewExpenseEntry,reason:string)=>{const saved=salaryFromApi(await payrollApi.correctSalaryPayout(await token(),id,salaryToApi(entry),reason));setItems(current=>[saved,...current.filter(existing=>existing.id!==id)].sort((a,b)=>b.date.localeCompare(a.date)||b.recordedAt.localeCompare(a.recordedAt)));},[]);const value=useMemo<SalaryDirectory>(()=>({items,loading,loadingMore:false,loadError,hasMore:false,loadedCount:items.length,reload,loadMore:async()=>{},addPayout,voidPayout,correctPayout}),[addPayout,correctPayout,items,loadError,loading,reload,voidPayout]);return createElement(SalaryDirectoryContext.Provider,{value},children); }
export function useSalaryDirectory(): SalaryDirectory { const value=useContext(SalaryDirectoryContext);if(!value)throw new Error("The salary workspace must be used within SalaryDirectoryProvider.");return value; }
export function usePagedSalaryPayouts(): PagedFinanceDirectory<ExpenseEntry> {
  const remote = useContext(SalaryDirectoryContext);
  if (!remote) throw new Error("Salary payouts must be rendered inside SalaryDirectoryProvider.");
  return remote;
}
