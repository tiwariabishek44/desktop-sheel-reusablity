import { ClinicError, type ClinicClient, type ClinicCommand } from "@/sdk/client";
import type {
  PatientLedger,
  PatientLedgerEntry,
  PatientPaymentCorrectionHistoryEntry,
  PatientPaymentInput,
  PatientPaymentMethod,
  PatientPaymentResponse,
  PatientLedgerMutationResult,
  PatientPaymentCorrectionInput,
  PatientPaymentsReport,
  PatientProductSaleInput,
  PatientProductSaleCorrectionInput,
  PatientProductSaleResponse,
  PatientProductSaleReportRow,
  PatientSalePatient,
  PatientSaleProduct,
} from "./types";

const paymentMethods = new Set<PatientPaymentMethod>([
  "cash",
  "esewa",
  "khalti",
  "card",
  "bank_transfer",
  "cheque",
]);
const ledgerTypes = new Set<PatientLedgerEntry["entryType"]>([
  "charge",
  "payment",
  "correction",
  "reversal",
]);
const patientIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function validReport(value: unknown): value is PatientPaymentsReport {
  if (!record(value) || !Array.isArray(value.received) || !Array.isArray(value.outstanding)) return false;
  const receivedValid = value.received.every((item) => record(item)
    && typeof item.patientLedgerEntryId === "string" && patientIdPattern.test(item.patientLedgerEntryId)
    && patientIdPattern.test(String(item.patientId))
    && typeof item.patientNumber === "string"
    && typeof item.patientName === "string"
    && typeof item.paymentDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.paymentDate)
    && typeof item.recordedAt === "string"
    && finiteNumber(item.amount) && item.amount >= 0
    && finiteNumber(item.discountAmount) && item.discountAmount >= 0
    && (item.status === "recorded" || item.status === "corrected" || item.status === "voided")
    && typeof item.editable === "boolean"
    && Number.isInteger(item.rowVersion) && Number(item.rowVersion) > 0
    && (item.paymentMethod === null || (typeof item.paymentMethod === "string" && paymentMethods.has(item.paymentMethod as PatientPaymentMethod)))
    && nullableString(item.receiptNumber)
    && nullableString(item.moneyAccountId)
    && nullableString(item.note));
  const outstandingValid = value.outstanding.every((item) => record(item)
    && patientIdPattern.test(String(item.patientId))
    && typeof item.patientNumber === "string"
    && typeof item.patientName === "string"
    && typeof item.planTitle === "string"
    && finiteNumber(item.currentDueAmount) && item.currentDueAmount >= 0);
  return receivedValid && outstandingValid;
}

function validLedgerEntry(value: unknown): value is PatientLedgerEntry {
  const validSale = (sale: unknown): boolean => sale === null || (record(sale)
    && typeof sale.patientProductSaleId === "string" && patientIdPattern.test(sale.patientProductSaleId)
    && validDate(sale.saleDate)
    && finiteNumber(sale.totalAmount) && sale.totalAmount > 0
    && Array.isArray(sale.lines) && sale.lines.every((line) => record(line)
      && typeof line.patientProductSaleLineId === "string" && patientIdPattern.test(line.patientProductSaleLineId)
      && (line.productId === null || (typeof line.productId === "string" && patientIdPattern.test(line.productId)))
      && typeof line.itemName === "string" && typeof line.unit === "string"
      && finiteNumber(line.quantity) && line.quantity > 0
      && finiteNumber(line.unitPrice) && line.unitPrice > 0
      && finiteNumber(line.amount) && line.amount > 0));
  return record(value)
    && typeof value.patientLedgerEntryId === "string" && value.patientLedgerEntryId.length > 0
    && typeof value.entryDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.entryDate)
    && typeof value.recordedAt === "string"
    && typeof value.entryType === "string" && ledgerTypes.has(value.entryType as PatientLedgerEntry["entryType"])
    && (value.status === "recorded" || value.status === "corrected" || value.status === "voided")
    && finiteNumber(value.amount) && value.amount >= 0
    && finiteNumber(value.discountAmount) && value.discountAmount >= 0
    && (value.paymentMethod === null || (typeof value.paymentMethod === "string" && paymentMethods.has(value.paymentMethod as PatientPaymentMethod)))
    && nullableString(value.moneyAccountId)
    && nullableString(value.receiptNumber)
    && nullableString(value.forLabel)
    && nullableString(value.note)
    && nullableString(value.reversesEntryId)
    && nullableString(value.supersedesEntryId)
    && nullableString(value.correctionReason)
    && Number.isInteger(value.rowVersion) && Number(value.rowVersion) > 0
    && typeof value.editable === "boolean"
    && finiteNumber(value.runningBalance)
    && (value.productSale === undefined || validSale(value.productSale));
}

function validPaymentCorrectionResponse(value: unknown): value is { correction: PatientLedgerMutationResult } {
  if (!record(value) || !record(value.correction)) return false;
  const result = value.correction;
  return typeof result.patientLedgerEntryId === "string" && patientIdPattern.test(result.patientLedgerEntryId)
    && finiteNumber(result.amount) && result.amount >= 0
    && (result.status === "corrected" || result.status === "voided")
    && finiteNumber(result.currentDueAmount) && result.currentDueAmount >= 0;
}

function validPaymentCorrectionHistory(value: unknown): value is { history: PatientPaymentCorrectionHistoryEntry[] } {
  return record(value) && Array.isArray(value.history) && value.history.every((entry) => record(entry)
    && (entry.action === "corrected" || entry.action === "voided")
    && finiteNumber(entry.oldAmount) && entry.oldAmount >= 0
    && finiteNumber(entry.newAmount) && entry.newAmount >= 0
    && finiteNumber(entry.oldDiscountAmount) && entry.oldDiscountAmount >= 0
    && finiteNumber(entry.newDiscountAmount) && entry.newDiscountAmount >= 0
    && typeof entry.oldPaymentMethod === "string" && paymentMethods.has(entry.oldPaymentMethod as PatientPaymentMethod)
    && typeof entry.newPaymentMethod === "string" && paymentMethods.has(entry.newPaymentMethod as PatientPaymentMethod)
    && validDate(entry.oldEntryDate) && validDate(entry.newEntryDate)
    && (entry.oldStatus === "recorded" || entry.oldStatus === "corrected")
    && (entry.newStatus === "corrected" || entry.newStatus === "voided")
    && typeof entry.reason === "string"
    && typeof entry.changedAt === "string" && !Number.isNaN(Date.parse(entry.changedAt))
    && Number.isInteger(entry.rowVersion) && Number(entry.rowVersion) > 1);
}

function validProductSaleCorrectionResponse(value: unknown): value is { correction: { patientProductSaleId: string; rowVersion: number; currentDueAmount: number } } {
  if (!record(value) || !record(value.correction)) return false;
  const correction = value.correction;
  return typeof correction.patientProductSaleId === "string" && patientIdPattern.test(correction.patientProductSaleId)
    && Number.isInteger(correction.rowVersion) && Number(correction.rowVersion) > 1
    && finiteNumber(correction.currentDueAmount) && correction.currentDueAmount >= 0;
}

function validLedger(value: unknown): value is PatientLedger {
  if (!record(value) || !record(value.summary) || !Array.isArray(value.entries)) return false;
  const summary = value.summary;
  return finiteNumber(summary.totalBilled) && summary.totalBilled >= 0
    && finiteNumber(summary.totalCollected) && summary.totalCollected >= 0
    && finiteNumber(summary.totalDiscount) && summary.totalDiscount >= 0
    && finiteNumber(summary.outstandingDue) && summary.outstandingDue >= 0
    && value.entries.every(validLedgerEntry)
    && nullableString(value.nextCursor);
}

function validPaymentResponse(value: unknown): value is PatientPaymentResponse {
  if (!record(value) || !record(value.payment)) return false;
  const payment = value.payment;
  return typeof payment.patientLedgerEntryId === "string" && payment.patientLedgerEntryId.length > 0
    && typeof payment.receiptNumber === "string" && payment.receiptNumber.length > 0
    && finiteNumber(payment.amount) && payment.amount >= 0
    && finiteNumber(payment.discountAmount) && payment.discountAmount >= 0
    && finiteNumber(payment.currentDueAmount) && payment.currentDueAmount >= 0;
}

function validSaleProduct(value: unknown): value is PatientSaleProduct {
  return record(value)
    && typeof value.productId === "string" && patientIdPattern.test(value.productId)
    && typeof value.name === "string" && value.name.length > 0
    && typeof value.unit === "string" && value.unit.length > 0
    && finiteNumber(value.defaultSellingPrice) && value.defaultSellingPrice >= 0;
}

function validSaleProductList(value: unknown): value is { products: PatientSaleProduct[] } {
  return record(value) && Array.isArray(value.products) && value.products.every(validSaleProduct);
}

function validProductSaleReportRow(value: unknown): value is PatientProductSaleReportRow {
  return record(value)
    && typeof value.patientProductSaleId === "string" && patientIdPattern.test(value.patientProductSaleId)
    && patientIdPattern.test(String(value.patientId))
    && typeof value.patientNumber === "string" && typeof value.patientName === "string"
    && validDate(value.saleDate) && typeof value.recordedAt === "string"
    && typeof value.patientLedgerEntryId === "string" && patientIdPattern.test(value.patientLedgerEntryId)
    && Number.isInteger(value.rowVersion) && Number(value.rowVersion) > 0
    && Number.isInteger(value.ledgerRowVersion) && Number(value.ledgerRowVersion) > 0
    && nullableString(value.note)
    && finiteNumber(value.totalAmount) && value.totalAmount > 0
    && Array.isArray(value.lines) && value.lines.length > 0 && value.lines.every((line) => record(line)
      && typeof line.patientProductSaleLineId === "string" && patientIdPattern.test(line.patientProductSaleLineId)
      && (line.productId === null || (typeof line.productId === "string" && patientIdPattern.test(line.productId)))
      && typeof line.itemName === "string" && typeof line.unit === "string"
      && finiteNumber(line.quantity) && line.quantity > 0
      && finiteNumber(line.unitPrice) && line.unitPrice > 0
      && finiteNumber(line.amount) && line.amount > 0);
}

function validProductSaleReport(value: unknown): value is { sales: PatientProductSaleReportRow[] } {
  return record(value) && Array.isArray(value.sales) && value.sales.every(validProductSaleReportRow);
}

function validPatientSearch(value: unknown): value is { patients: PatientSalePatient[] } {
  return record(value) && Array.isArray(value.patients) && value.patients.every((patient) => record(patient)
    && typeof patient.patientId === "string" && patientIdPattern.test(patient.patientId)
    && typeof patient.patientNumber === "string" && typeof patient.fullName === "string"
    && nullableString(patient.phone));
}

function validProductSaleResponse(value: unknown): value is PatientProductSaleResponse {
  if (!record(value) || !record(value.sale)) return false;
  const sale = value.sale;
  return typeof sale.patientProductSaleId === "string" && patientIdPattern.test(sale.patientProductSaleId)
    && typeof sale.patientLedgerEntryId === "string" && patientIdPattern.test(sale.patientLedgerEntryId)
    && finiteNumber(sale.totalAmount) && sale.totalAmount > 0
    && finiteNumber(sale.currentDueAmount) && sale.currentDueAmount >= 0;
}

function patientPath(patientId: string, resource: "ledger" | "payments"): string {
  if (!patientIdPattern.test(patientId)) throw new ClinicError("INVALID_REQUEST", "The patient identifier is invalid.");
  return `/v1/patients/${patientId}/${resource}`;
}

export class PatientPaymentsApi {
  constructor(private readonly client: ClinicClient) {}

  async report(from?: string, to?: string, signal?: AbortSignal): Promise<PatientPaymentsReport> {
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    const queryString = query.toString();
    const response: unknown = await this.client.read(
      `/v1/patient-payments${queryString ? `?${queryString}` : ""}`,
      signal,
    );
    if (!validReport(response)) {
      throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid patient payments report.");
    }
    return response;
  }

  async saleProducts(signal?: AbortSignal): Promise<PatientSaleProduct[]> {
    const response: unknown = await this.client.read("/v1/patient-product-sales/products", signal);
    if (!validSaleProductList(response)) throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid patient sale product list.");
    return response.products;
  }

  async productSales(from?: string, to?: string, signal?: AbortSignal): Promise<PatientProductSaleReportRow[]> {
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    const search = query.toString();
    const response: unknown = await this.client.read(`/v1/patient-product-sales${search ? `?${search}` : ""}`, signal);
    if (!validProductSaleReport(response)) throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid patient product sales list.");
    return response.sales;
  }

  async searchSalePatients(query: string, signal?: AbortSignal): Promise<PatientSalePatient[]> {
    const normalized = query.trim();
    if (!normalized) return [];
    const params = new URLSearchParams({ q: normalized, limit: "8" });
    const response: unknown = await this.client.read(`/v1/patients?${params.toString()}`, signal);
    if (!validPatientSearch(response)) throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid patient search result.");
    return response.patients;
  }

  async ledger(patientId: string, cursor?: string, month?: string, signal?: AbortSignal): Promise<PatientLedger> {
    const query = new URLSearchParams();
    if (month) query.set("month", month);
    if (cursor) query.set("cursor", cursor);
    const queryString = query.toString();
    const response: unknown = await this.client.read(
      `${patientPath(patientId, "ledger")}${queryString ? `?${queryString}` : ""}`,
      signal,
    );
    if (!record(response) || !validLedger(response.ledger)) {
      throw new ClinicError("INVALID_RESPONSE", "The clinic returned an invalid patient ledger.");
    }
    return response.ledger;
  }

  async paymentCorrectionHistory(paymentEntryId: string, signal?: AbortSignal): Promise<PatientPaymentCorrectionHistoryEntry[]> {
    if (!patientIdPattern.test(paymentEntryId)) throw new ClinicError("INVALID_REQUEST", "The payment identifier is invalid.");
    const response: unknown = await this.client.read(`/v1/patient-payments/${paymentEntryId}/history`, signal);
    if (!validPaymentCorrectionHistory(response)) {
      throw new ClinicError("INVALID_RESPONSE", "The clinic returned invalid payment correction history.");
    }
    return response.history;
  }

  createPayment(input: PatientPaymentInput): ClinicCommand<PatientPaymentResponse> {
    return this.client.command(
      "POST",
      patientPath(input.patientId, "payments"),
      input,
      validPaymentResponse,
    );
  }

  createProductSale(input: PatientProductSaleInput): ClinicCommand<PatientProductSaleResponse> {
    return this.client.command(
      "POST",
      `/v1/patients/${input.patientId}/product-sales`,
      input,
      validProductSaleResponse,
    );
  }

  correctProductSale(saleId: string, input: PatientProductSaleCorrectionInput): ClinicCommand<{ correction: { patientProductSaleId: string; rowVersion: number; currentDueAmount: number } }> {
    if (!patientIdPattern.test(saleId)) throw new ClinicError("INVALID_REQUEST", "The product sale identifier is invalid.");
    return this.client.command(
      "POST",
      `/v1/patient-product-sales/${saleId}/correct`,
      input,
      validProductSaleCorrectionResponse,
    );
  }

  correctPatientPayment(entry: Pick<PatientLedgerEntry, "patientLedgerEntryId">, input: PatientPaymentCorrectionInput): ClinicCommand<{ correction: PatientLedgerMutationResult }> {
    if (!patientIdPattern.test(entry.patientLedgerEntryId)) throw new ClinicError("INVALID_REQUEST", "The payment identifier is invalid.");
    return this.client.command(
      "POST",
      `/v1/patient-payments/${entry.patientLedgerEntryId}/correct`,
      input,
      validPaymentCorrectionResponse,
    );
  }
}
