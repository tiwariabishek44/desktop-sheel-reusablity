import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { PackagePlus, Plus, Search, Trash2 } from "lucide-react";
import { ClinicError } from "@/sdk/client";
import { formatDateShort, isInBSMonth, todayISO } from "@/shared/dates/nepaliDate";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import MonthPicker from "@/shared/dates/MonthPicker";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import { DataTable, EmptyState, Field, Input, Modal, ModalBody, ModalError, Page, PageHeader, SearchBox, Select, Textarea, type Column } from "@/shared/ui/workspace-primitives";
import { decimalInput, decimalNumber, roundMoney } from "../patient-payments/money";
import { PatientPaymentsApi } from "../patient-payments/api";
import { productUnits } from "../product-list/types";
import type { PatientProductSaleCorrectionInput, PatientProductSaleInput, PatientProductSaleReportRow, PatientSalePatient, PatientSaleProduct } from "../patient-payments/types";
import { formatNpr } from "@/features/finance/internal/lib/domain";

type SaleLine = { key: number; sourceLineId: string | null; snapshotName: string | null; productId: string; unit: string; quantity: string; unitPrice: string };
type SaleLineField = "product" | "unit" | "quantity" | "unitPrice";
type SaleCommand = ReturnType<PatientPaymentsApi["createProductSale"]> | ReturnType<PatientPaymentsApi["correctProductSale"]>;
const MAX_SALE_LINES = 50;

function readableWriteError(cause: unknown): string {
  if (cause instanceof ClinicError) {
    if (cause.code === "FORBIDDEN" || cause.code === "ACCESS_DENIED") return "Your clinic role cannot record or correct patient product sales.";
    if (cause.code === "AUTH_REQUIRED" || cause.code === "STALE_SESSION") return "The clinic session changed. Reopen Finance from Dental OS.";
    if (cause.code === "CONFLICT") return "The sale or selected product changed. Refresh the list and review the sale.";
    if (cause.code === "VALIDATION") return "Review the selected patient, sale date, product quantities and prices.";
    if (cause.outcome === "unknown") return "The clinic could not confirm this sale. Keep this dialog open and retry the same request.";
    return cause.message || "The product sale could not be saved.";
  }
  return cause instanceof Error ? cause.message : "The product sale could not be saved.";
}

function patientQueryMatches(patient: PatientSalePatient, query: string): boolean {
  const search = query.trim().toLocaleLowerCase();
  return !search || patient.fullName.toLocaleLowerCase().includes(search)
    || patient.patientNumber.toLocaleLowerCase().includes(search)
    || (patient.phone ?? "").toLocaleLowerCase().includes(search);
}

function draftLines(lines: PatientProductSaleReportRow["lines"]): SaleLine[] {
  return lines.map((line, index) => ({
    key: index + 1,
    sourceLineId: line.patientProductSaleLineId,
    snapshotName: line.itemName,
    productId: line.productId ?? "",
    unit: line.unit,
    quantity: String(line.quantity),
    unitPrice: String(line.unitPrice),
  }));
}

export default function ProductSalesView({
  api,
  sales,
  products,
  month,
  onMonthChange,
  loading,
  loadError,
  productError,
  canCollect,
  canCorrect,
  onNavigationLockChange,
  onModalStateChange,
  onSaved,
}: {
  api: PatientPaymentsApi;
  sales: PatientProductSaleReportRow[];
  products: PatientSaleProduct[];
  month: string;
  onMonthChange: (value: string) => void;
  loading: boolean;
  loadError: string | null;
  productError: string | null;
  canCollect: boolean;
  canCorrect: boolean;
  onNavigationLockChange: (locked: boolean) => void;
  onModalStateChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
}) {
  const { showSuccess, showError } = useClinicSnackbar();
  const [term, setTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [detailsSale, setDetailsSale] = useState<PatientProductSaleReportRow | null>(null);
  const [editingSale, setEditingSale] = useState<PatientProductSaleReportRow | null>(null);
  const [patient, setPatient] = useState<PatientSalePatient | null>(null);
  const [patientQuery, setPatientQuery] = useState("");
  const [patientMatches, setPatientMatches] = useState<PatientSalePatient[]>([]);
  const [patientIndex, setPatientIndex] = useState(-1);
  const [patientSearchBusy, setPatientSearchBusy] = useState(false);
  const [patientSearchError, setPatientSearchError] = useState("");
  const [saleDate, setSaleDate] = useState(todayISO());
  const [saleNote, setSaleNote] = useState("");
  const [voidSaleSelected, setVoidSaleSelected] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [unknownWrite, setUnknownWrite] = useState(false);
  const saleCommandRef = useRef<SaleCommand | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const addLineButtonRef = useRef<HTMLButtonElement | null>(null);
  const lineFieldsRef = useRef<HTMLElement | null>(null);
  const pendingFocusRef = useRef<{ key: number; field: SaleLineField } | "add-button" | null>(null);
  const lineKeyRef = useRef(0);
  const lookupSequence = useRef(0);
  const modalBusy = modalOpen || saving || unknownWrite;
  const correctionMode = Boolean(editingSale);

  const rows = useMemo(() => {
    const query = term.trim().toLocaleLowerCase();
    return sales
      .filter((sale) => isInBSMonth(sale.saleDate, month))
      .filter((sale) => !query || sale.patientName.toLocaleLowerCase().includes(query)
        || sale.patientNumber.toLocaleLowerCase().includes(query)
        || sale.lines.some((line) => line.itemName.toLocaleLowerCase().includes(query)))
      .sort((left, right) => right.saleDate.localeCompare(left.saleDate) || right.recordedAt.localeCompare(left.recordedAt));
  }, [month, sales, term]);

  const columns: Column<PatientProductSaleReportRow>[] = [
    { key: "sn", header: "S.N.", align: "center", width: "6%", render: (_sale, index) => <span style={{ color: "var(--ink-3)" }}>{index + 1}</span> },
    { key: "date", header: "Date", sortable: true, nowrap: true, width: "12%", value: (sale) => sale.saleDate, render: (sale) => formatDateShort(sale.saleDate) },
    { key: "patient", header: "Patient", sortable: true, width: "19%", value: (sale) => sale.patientName, render: (sale) => <div className="productSalePatientCell"><strong>{sale.patientName}</strong><small>{sale.patientNumber}</small></div> },
    { key: "items", header: "Products sold", width: "28%", value: (sale) => sale.lines.map((line) => line.itemName).join(" | "), render: (sale) => <div className="productSaleItemsCell">{sale.lines.map((line) => <span key={line.patientProductSaleLineId}>{line.itemName}</span>)}</div> },
    { key: "total", header: "Total", align: "right", sortable: true, nowrap: true, width: "13%", total: true, value: (sale) => sale.totalAmount, totalFormat: (sum) => <strong>{formatNpr(sum)}</strong>, render: (sale) => formatNpr(sale.totalAmount) },
    { key: "action", header: "Action", align: "right", nowrap: true, width: "22%", render: (sale) => <div className="patientPaymentActions">
      <button className="btn btn-outline btn-sm" type="button" onClick={() => setDetailsSale(sale)}>Details</button>
      {canCorrect ? <button className="btn btn-primary btn-sm" type="button" onClick={() => void openCorrection(sale)}>Correct</button> : null}
    </div> },
  ];

  useEffect(() => {
    onNavigationLockChange(modalBusy);
    onModalStateChange(modalBusy);
    return () => {
      onNavigationLockChange(false);
      onModalStateChange(false);
    };
  }, [modalBusy, onModalStateChange, onNavigationLockChange]);

  useEffect(() => {
    if (!modalOpen || patient || !patientQuery.trim()) {
      lookupSequence.current += 1;
      setPatientMatches([]);
      setPatientIndex(-1);
      setPatientSearchBusy(false);
      return;
    }
    const sequence = ++lookupSequence.current;
    const controller = new AbortController();
    setPatientSearchBusy(true);
    setPatientSearchError("");
    const timer = window.setTimeout(() => {
      void api.searchSalePatients(patientQuery, controller.signal)
        .then((matches) => {
          if (sequence !== lookupSequence.current) return;
          const filtered = matches.filter((candidate) => patientQueryMatches(candidate, patientQuery));
          setPatientMatches(filtered);
          setPatientIndex(filtered.length ? 0 : -1);
        })
        .catch((cause) => {
          if (sequence !== lookupSequence.current || controller.signal.aborted) return;
          setPatientMatches([]);
          setPatientIndex(-1);
          setPatientSearchError(readableWriteError(cause));
        })
        .finally(() => {
          if (sequence === lookupSequence.current) setPatientSearchBusy(false);
        });
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [api, modalOpen, patient, patientQuery]);

  useEffect(() => {
    if (!modalOpen || correctionMode) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [correctionMode, modalOpen]);

  useLayoutEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    if (pending === "add-button") {
      if (!addLineButtonRef.current) return;
      pendingFocusRef.current = null;
      addLineButtonRef.current.focus();
      return;
    }
    const control = lineFieldsRef.current?.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[data-sale-line="${pending.key}"][data-sale-field="${pending.field}"]`,
    );
    if (!control) return;
    pendingFocusRef.current = null;
    control.focus();
    if (control instanceof HTMLInputElement && pending.field !== "product") control.select();
  }, [lines]);

  const clearForm = () => {
    setModalOpen(false);
    setEditingSale(null);
    setPatient(null);
    setPatientQuery("");
    setPatientMatches([]);
    setPatientIndex(-1);
    setPatientSearchError("");
    setSaleDate(todayISO());
    setSaleNote("");
    setVoidSaleSelected(false);
    setCorrectionReason("");
    setLines([]);
    setFormError("");
    setSaving(false);
    setUnknownWrite(false);
    saleCommandRef.current = null;
  };

  const openForm = () => {
    if (!canCollect || !products.length || productError) return;
    clearForm();
    setLines([{ key: lineKeyRef.current++, sourceLineId: null, snapshotName: null, productId: "", unit: products[0]?.unit ?? "piece", quantity: "1", unitPrice: "" }]);
    setModalOpen(true);
  };

  const closeForm = () => {
    if (saving || unknownWrite) return;
    clearForm();
  };

  async function openCorrection(sale: PatientProductSaleReportRow) {
    if (!canCorrect || saving) return;
    setDetailsSale(null);
    setEditingSale(sale);
    setPatient({ patientId: sale.patientId, patientNumber: sale.patientNumber, fullName: sale.patientName, phone: null });
    setSaleDate(sale.saleDate);
    setSaleNote(sale.note ?? "");
    setLines(draftLines(sale.lines));
    setVoidSaleSelected(false);
    setCorrectionReason("");
    setFormError("");
    setSaving(false);
    setUnknownWrite(false);
    saleCommandRef.current = null;
    setModalOpen(true);
  }

  const maxLines = Math.min(products.length, MAX_SALE_LINES);
  const canAddLine = !saving && !unknownWrite && !voidSaleSelected && lines.length < maxLines;
  const saleTotal = roundMoney(lines.reduce((sum, line) => sum + (line.productId || line.sourceLineId ? roundMoney(decimalNumber(line.quantity) * decimalNumber(line.unitPrice)) : 0), 0));

  const addLine = () => {
    if (!canAddLine) return;
    const product = products.find((candidate) => !lines.some((line) => line.productId === candidate.productId));
    if (!product) return;
    const key = lineKeyRef.current++;
    pendingFocusRef.current = { key, field: "product" };
    setLines((current) => [...current, { key, sourceLineId: null, snapshotName: null, productId: product.productId, unit: product.unit, quantity: "1", unitPrice: "" }]);
    setFormError("");
  };

  const removeLine = (key: number) => {
    if (saving || unknownWrite || voidSaleSelected) return;
    const index = lines.findIndex((line) => line.key === key);
    const focusTarget = lines[index + 1] ?? lines[index - 1];
    pendingFocusRef.current = focusTarget ? { key: focusTarget.key, field: "product" } : "add-button";
    setLines((current) => current.filter((line) => line.key !== key));
    setFormError("");
  };

  const updateLine = (key: number, field: "productId" | "unit" | "quantity" | "unitPrice", value: string) => {
    if (saving || unknownWrite || voidSaleSelected) return;
    setLines((current) => current.map((line) => {
      if (line.key !== key) return line;
      if (field === "productId") {
        const selected = products.find((product) => product.productId === value);
        return { ...line, productId: value, unit: selected?.unit ?? line.unit, unitPrice: "" };
      }
      if (field === "unit") return { ...line, unit: value };
      if (field === "quantity") return { ...line, quantity: decimalInput(value, 3) };
      return { ...line, unitPrice: decimalInput(value, 2) };
    }));
    setFormError("");
  };

  const focusLineField = (key: number, field: SaleLineField) => {
    const control = lineFieldsRef.current?.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[data-sale-line="${key}"][data-sale-field="${field}"]`,
    );
    if (!control) {
      pendingFocusRef.current = { key, field };
      return;
    }
    control.focus();
    if (control instanceof HTMLInputElement && field !== "product") control.select();
  };

  const handleSaleKeyDown = (event: ReactKeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Enter" || event.defaultPrevented || !(event.target instanceof HTMLElement)) return;
    const target = event.target;
    if (target.id === "product-sale-patient-search") {
      if (patientMatches.length && patientIndex >= 0) {
        event.preventDefault();
        event.stopPropagation();
        choosePatient(patientMatches[patientIndex]);
      } else if (!patient) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    const field = target.dataset.saleField as SaleLineField | undefined;
    const key = Number(target.dataset.saleLine);
    if (!Number.isInteger(key) || !field || !["product", "unit", "quantity", "unitPrice"].includes(field)) return;
    event.preventDefault();
    event.stopPropagation();
    if (field === "product") focusLineField(key, "unit");
    else if (field === "unit") focusLineField(key, "quantity");
    else if (field === "quantity") focusLineField(key, "unitPrice");
    else {
      const currentIndex = lines.findIndex((line) => line.key === key);
      const nextLine = lines[currentIndex + 1];
      if (nextLine) focusLineField(nextLine.key, "product");
      else if (canAddLine) addLine();
      else addLineButtonRef.current?.focus();
    }
  };

  const handlePatientKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && patientMatches.length) {
      event.preventDefault();
      setPatientIndex((current) => current < patientMatches.length - 1 ? current + 1 : 0);
    } else if (event.key === "ArrowUp" && patientMatches.length) {
      event.preventDefault();
      setPatientIndex((current) => current > 0 ? current - 1 : patientMatches.length - 1);
    } else if (event.key === "Escape" && patientMatches.length) {
      event.preventDefault();
      setPatientMatches([]);
      setPatientIndex(-1);
    }
  };

  const choosePatient = (next: PatientSalePatient) => {
    setPatient(next);
    setPatientQuery("");
    setPatientMatches([]);
    setPatientIndex(-1);
    setPatientSearchError("");
    setFormError("");
    const firstLine = lines[0];
    window.setTimeout(() => firstLine ? focusLineField(firstLine.key, "product") : addLineButtonRef.current?.focus(), 0);
  };

  const changePatient = () => {
    if (saving || unknownWrite || correctionMode) return;
    setPatient(null);
    setPatientQuery("");
    setPatientMatches([]);
    setPatientIndex(-1);
    setFormError("");
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  const executeSale = async (command: SaleCommand) => {
    setSaving(true);
    setFormError("");
    try {
      await command.execute();
      saleCommandRef.current = null;
      setUnknownWrite(false);
      clearForm();
      showSuccess(correctionMode ? "Product sale corrected." : "Product sale recorded.");
      try {
        await onSaved();
      } catch {
        showError("Sale saved, but the Product Sold list could not be refreshed. Use Refresh before relying on the list.");
      }
    } catch (cause) {
      if (cause instanceof ClinicError && cause.outcome === "unknown") {
        saleCommandRef.current = command;
        setUnknownWrite(true);
      } else {
        saleCommandRef.current = null;
        setUnknownWrite(false);
      }
      const message = readableWriteError(cause);
      setFormError(message);
      showError(message);
    } finally {
      setSaving(false);
    }
  };

  const submitSale = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !modalOpen) return;
    if (unknownWrite && saleCommandRef.current) {
      await executeSale(saleCommandRef.current);
      return;
    }
    if (!patient) return setFormError("Search for and select a patient first.");
    if (!saleDate) return setFormError("Choose the sale date.");
    if (saleDate > todayISO()) return setFormError("Sale date cannot be in the future.");
    if (correctionMode && !editingSale) return setFormError("The sale details are still loading. Refresh the list before correcting.");
    if (correctionMode && !correctionReason.trim()) return setFormError("Enter a reason so this correction can be reviewed later.");
    if (!voidSaleSelected && !lines.length) return setFormError("Add at least one product to the sale.");
    if (!voidSaleSelected && lines.some((line) => (!line.productId && !line.sourceLineId)
      || !productUnits.includes(line.unit as (typeof productUnits)[number])
      || !Number.isFinite(decimalNumber(line.quantity)) || decimalNumber(line.quantity) <= 0 || decimalNumber(line.quantity) > 1_000_000
      || !Number.isFinite(decimalNumber(line.unitPrice)) || decimalNumber(line.unitPrice) <= 0 || decimalNumber(line.unitPrice) > 100_000_000)) {
      return setFormError("Each product needs a positive quantity and unit price.");
    }
    const selectedIds = lines.map((line) => line.productId).filter(Boolean);
    if (!voidSaleSelected && new Set(selectedIds).size !== selectedIds.length) return setFormError("Choose each product only once and change its quantity instead.");

    let command: SaleCommand;
    if (correctionMode && editingSale) {
      const input: PatientProductSaleCorrectionInput = {
        patientId: patient.patientId,
        expectedRowVersion: editingSale.rowVersion,
        expectedLedgerRowVersion: editingSale.ledgerRowVersion,
        reason: correctionReason.trim(),
        saleDate,
        lines: voidSaleSelected ? null : lines.map((line) => ({
            patientProductSaleLineId: line.sourceLineId,
            productId: line.productId || null,
            unit: line.unit,
            quantity: decimalNumber(line.quantity),
            unitPrice: roundMoney(decimalNumber(line.unitPrice)),
          })),
        note: voidSaleSelected ? editingSale.note : saleNote.trim() || null,
      };
      command = api.correctProductSale(editingSale.patientProductSaleId, input);
    } else {
      const input: PatientProductSaleInput = {
        patientId: patient.patientId,
        saleDate,
        lines: lines.map((line) => ({ productId: line.productId, unit: line.unit, quantity: decimalNumber(line.quantity), unitPrice: roundMoney(decimalNumber(line.unitPrice)) })),
      };
      command = api.createProductSale(input);
    }
    saleCommandRef.current = command;
    await executeSale(command);
  };

  return (
    <Page sheet standardPage>
      <PageHeader title="Product Sold" icon={<PackagePlus size={17} style={{ color: "var(--acc)" }} />}>
        {canCollect ? <ClinicActionButton size="compact" onClick={openForm} disabled={!products.length || Boolean(productError)}><Plus size={16} /> Add product sold</ClinicActionButton> : null}
      </PageHeader>
      {productError ? <p className="product-sale-warning" role="alert">Sellable products could not be loaded — {productError}. Refresh before recording a sale.</p> : null}
      <div className="product-sale-table">
        <DataTable<PatientProductSaleReportRow>
          rows={rows}
          rowKey={(sale) => sale.patientProductSaleId}
          noun="product sales"
          standardPage
          totalsLabel="Total sold"
          filters={<div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <MonthPicker value={month} onChange={onMonthChange} allowAll max={todayISO().slice(0, 7)} />
            <SearchBox placeholder="Search patient or product…" value={term} onChange={(event) => setTerm(event.target.value)} />
          </div>}
          loading={loading}
          loadingLabel="Loading patient product sales…"
          error={loadError ? `Couldn't load sales — ${loadError}` : undefined}
          errorHint="Check your clinic connection and refresh the product sales list."
          empty={<EmptyState icon={<Search size={26} />} message={sales.length === 0 ? "No product sales recorded yet." : "No product sales match this search or month."} />}
          columns={columns}
        />
      </div>

      {detailsSale ? <Modal title="Product sale details" onClose={() => setDetailsSale(null)} maxWidth={760}>
        <ModalBody className="product-sale-details">
          <dl className="patientBillingDetailGrid">
            <div><dt>Patient</dt><dd>{detailsSale.patientName} · {detailsSale.patientNumber}</dd></div>
            <div><dt>Sale date</dt><dd>{formatDateShort(detailsSale.saleDate)}</dd></div>
          </dl>
          <div className="patientCollectionTableScroll">
            <table className="patientBillingDetailsTable">
              <thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead>
              <tbody>{detailsSale.lines.map((line) => <tr key={line.patientProductSaleLineId}>
                <td>{line.itemName}</td><td>{line.quantity} {line.unit}</td><td>{formatNpr(line.unitPrice)}</td><td><strong>{formatNpr(line.amount)}</strong></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="patientCollectionSaleTotal"><span>Sale total</span><strong>{formatNpr(detailsSale.totalAmount)}</strong></div>
          <div className="product-sale-form-actions"><button type="button" className="btn btn-secondary" onClick={() => setDetailsSale(null)}>Close</button></div>
        </ModalBody>
      </Modal> : null}

      {modalOpen ? (
        <Modal title={correctionMode ? "Correct product sale" : "Add product sold"} onClose={closeForm} maxWidth={900}>
          <ModalBody as="form" noValidate className="product-sale-form" onSubmit={(event) => void submitSale(event)} onKeyDown={handleSaleKeyDown}>
            {patient ? (
              <section className="product-sale-selected-patient" aria-label="Selected patient">
                <div><strong>{patient.fullName}</strong><small>{patient.patientNumber}{patient.phone ? ` · ${patient.phone}` : ""}</small></div>
                {!correctionMode ? <button type="button" className="btn btn-secondary btn-sm" disabled={saving || unknownWrite} onClick={changePatient}>Change patient</button> : null}
              </section>
            ) : (
              <Field label="Find patient" required htmlFor="product-sale-patient-search" error={patientSearchError || undefined}>
                <Input
                  ref={searchInputRef}
                  id="product-sale-patient-search"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  name="finance-product-sale-patient-lookup"
                  data-1p-ignore
                  data-lpignore="true"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-controls="product-sale-patient-matches"
                  aria-expanded={patientMatches.length > 0}
                  aria-activedescendant={patientIndex >= 0 ? `product-sale-patient-match-${patientMatches[patientIndex]?.patientId}` : undefined}
                  value={patientQuery}
                  disabled={saving || unknownWrite}
                  onChange={(event) => { setPatientQuery(event.target.value); setPatientSearchError(""); setFormError(""); }}
                  onKeyDown={handlePatientKeyDown}
                  placeholder="Search by name, record ID or phone"
                />
                {patientMatches.length ? (
                  <div className="product-sale-patient-matches" id="product-sale-patient-matches" role="listbox" aria-label="Patient suggestions">
                    {patientMatches.map((match, index) => (
                      <button
                        aria-selected={index === patientIndex}
                        className={index === patientIndex ? "product-sale-patient-match-active" : undefined}
                        id={`product-sale-patient-match-${match.patientId}`}
                        key={match.patientId}
                        role="option"
                        type="button"
                        onClick={() => choosePatient(match)}
                      >{match.fullName}<small>{match.patientNumber}{match.phone ? ` · ${match.phone}` : ""}</small></button>
                    ))}
                  </div>
                ) : patientSearchBusy ? <small className="product-sale-search-hint">Searching registered patients…</small>
                  : patientQuery && !patientSearchError ? <small className="product-sale-search-hint">No matching registered patient.</small> : null}
              </Field>
            )}

            {correctionMode ? <div className="patientCollectionVoidControl">
              <label className="patientCollectionVoidToggle" htmlFor="product-sale-void">
                <input id="product-sale-void" type="checkbox" checked={voidSaleSelected} disabled={saving || unknownWrite} onChange={(event) => { setVoidSaleSelected(event.target.checked); setFormError(""); }} />
                <span>Void product sale</span>
              </label>
              {voidSaleSelected ? <p className="patientCollectionVoidNotice" role="status">When you save, this sale will be marked void. Its history remains available for audit.</p> : null}
            </div> : null}

            {!voidSaleSelected ? <>
              <Field label="Sale date" required htmlFor="standalone-product-sale-date">
                <DatePicker id="standalone-product-sale-date" value={saleDate} onChange={(value) => { setSaleDate(value); setFormError(""); }} max={todayISO()} fluid disabled={saving || unknownWrite} />
              </Field>

              <section ref={lineFieldsRef} className="patientSaleSection">
                <div className="patientSaleSectionHeader">
                  <span>{lines.length} / {maxLines} products</span>
                  {lines.length === 0 ? <button ref={addLineButtonRef} className="purchase-add-row" type="button" title="Add product" aria-label="Add product" disabled={!patient || !canAddLine} onClick={addLine}><Plus size={17} /></button> : null}
                </div>
                {productError ? <p className="patientPaymentBalanceHint">Product list unavailable — {productError}</p> : null}
                {!productError && products.length === 0 ? <p className="patientPaymentBalanceHint">No products are currently marked for patient sales.</p> : null}
                {lines.map((line, index) => {
                  const selected = products.find((product) => product.productId === line.productId);
                  const lineAmount = roundMoney(decimalNumber(line.quantity) * decimalNumber(line.unitPrice));
                  return (
                    <div key={line.key} className="patientSaleLineGrid" role="group" aria-label={`Product sale line ${index + 1}`}>
                      <Field label="Product Name">
                        <Select data-sale-line={line.key} data-sale-field="product" aria-label={`Product for line ${index + 1}`} value={line.productId} disabled={saving || unknownWrite} onChange={(event) => updateLine(line.key, "productId", event.target.value)}>
                          {!selected ? <option value={line.productId}>{line.snapshotName ?? "Select product"}</option> : null}
                          {products.filter((product) => product.productId === line.productId || !lines.some((other) => other.key !== line.key && other.productId === product.productId)).map((product) => (
                            <option key={product.productId} value={product.productId}>{product.name}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Unit">
                        <Select data-sale-line={line.key} data-sale-field="unit" aria-label={`Sale unit for line ${index + 1}`} value={line.unit} disabled={saving || unknownWrite} onChange={(event) => updateLine(line.key, "unit", event.target.value)}>
                          {productUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                        </Select>
                      </Field>
                      <Field label="Qty"><Input data-sale-line={line.key} data-sale-field="quantity" aria-label={`Quantity for ${selected?.name ?? `line ${index + 1}`}`} inputMode="decimal" value={line.quantity} disabled={saving || unknownWrite} onChange={(event) => updateLine(line.key, "quantity", event.target.value)} /></Field>
                      <Field label="Rate (NPR)"><Input data-sale-line={line.key} data-sale-field="unitPrice" aria-label={`Unit price for ${selected?.name ?? `line ${index + 1}`} in NPR`} inputMode="decimal" min={0.01} max={100_000_000} step={0.01} placeholder="Enter sale price" value={line.unitPrice} disabled={saving || unknownWrite} onChange={(event) => updateLine(line.key, "unitPrice", event.target.value)} /></Field>
                      <div className="patientSaleLineAmount"><span>Total (NPR)</span><strong>{formatNpr(lineAmount)}</strong></div>
                      <div className="purchase-line-actions patientSaleLineActions">
                        {index === lines.length - 1 ? <button ref={addLineButtonRef} className="purchase-add-row" type="button" title="Add product" aria-label={`Add another product after line ${index + 1}`} disabled={!canAddLine} onClick={addLine}><Plus size={17} /></button> : null}
                        <button className="btn btn-icon btn-ghost btn-sm" type="button" title="Remove product" aria-label={`Remove ${selected?.name ?? `product line ${index + 1}`}`} disabled={saving || unknownWrite} onClick={() => removeLine(line.key)} style={{ color: "var(--danger, #b42318)" }}><Trash2 size={15} /></button>
                      </div>
                    </div>
                  );
                })}
              </section>
              {correctionMode ? <Field label="Sale note"><Textarea value={saleNote} disabled={saving || unknownWrite || voidSaleSelected} maxLength={200} rows={3} placeholder="Add a note (optional)" onChange={(event) => setSaleNote(event.target.value)} /></Field> : null}
              <div className="patientSaleTotal"><span>Total ({lines.length} {lines.length === 1 ? "item" : "items"})</span><strong>{formatNpr(saleTotal)}</strong></div>
            </> : null}

            {correctionMode ? <Field label="Correction reason" required><Input value={correctionReason} disabled={saving || unknownWrite} maxLength={500} placeholder="Why is this sale being corrected?" onChange={(event) => { setCorrectionReason(event.target.value); setFormError(""); }} /></Field> : null}
            {formError ? <ModalError>{formError}</ModalError> : null}
            <div className="product-sale-form-actions">
              <button type="button" className="btn btn-secondary" disabled={saving || unknownWrite} onClick={closeForm}>Cancel</button>
              <ClinicActionButton type="submit" disabled={saving || !patient || (!voidSaleSelected && lines.length === 0) || (!correctionMode && !canCollect) || (!correctionMode && (Boolean(productError) || products.length === 0))}>
                {saving ? "Saving…" : unknownWrite ? "Retry original save" : correctionMode ? "Save correction" : "Record product sale"}
              </ClinicActionButton>
            </div>
          </ModalBody>
        </Modal>
      ) : null}
    </Page>
  );
}
