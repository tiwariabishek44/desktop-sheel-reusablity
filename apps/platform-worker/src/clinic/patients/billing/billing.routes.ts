const patientBillingPattern = /^\/v1\/patients\/[0-9a-f-]{36}\/(payments|ledger|product-sales)$/i;
const ledgerCommandRoute = /^\/v1\/patient-ledger\/[0-9a-f-]{36}\/(correct|reverse)$/i;
const productSaleCorrectionRoute = /^\/v1\/patient-product-sales\/[0-9a-f-]{36}\/correct$/i;
const paymentCorrectionRoute = /^\/v1\/patient-payments\/[0-9a-f-]{36}\/correct$/i;
const paymentCorrectionHistoryRoute = /^\/v1\/patient-payments\/[0-9a-f-]{36}\/history$/i;

export function isPatientBillingRoute(pathname: string): boolean {
  return pathname === "/v1/patient-payments" || pathname === "/v1/patient-product-sales" || pathname === "/v1/patient-product-sales/products" || patientBillingPattern.test(pathname) || ledgerCommandRoute.test(pathname) || productSaleCorrectionRoute.test(pathname) || paymentCorrectionRoute.test(pathname) || paymentCorrectionHistoryRoute.test(pathname);
}

export async function patientBillingRoute(request: Request, env: TenantBoundEnv, actor: PatientActor): Promise<Response | null> {
  const url = new URL(request.url);
  const paymentMatch = url.pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/payments$/i);
  const productSaleMatch = url.pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/product-sales$/i);
  const ledgerMatch = url.pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/ledger$/i);
  const correctionMatch = url.pathname.match(/^\/v1\/patient-ledger\/([0-9a-f-]{36})\/correct$/i);
  const reversalMatch = url.pathname.match(/^\/v1\/patient-ledger\/([0-9a-f-]{36})\/reverse$/i);
  const productSaleCorrectionMatch = url.pathname.match(/^\/v1\/patient-product-sales\/([0-9a-f-]{36})\/correct$/i);
  const paymentCorrectionMatch = url.pathname.match(/^\/v1\/patient-payments\/([0-9a-f-]{36})\/correct$/i);
  const paymentCorrectionHistoryMatch = url.pathname.match(/^\/v1\/patient-payments\/([0-9a-f-]{36})\/history$/i);
  if (request.method === "GET" && url.pathname === "/v1/patient-payments") {
    requireClinicCapability(actor, "patient_payments.outstanding.read");
    const report = await readPatientPayments(actor, url.searchParams.get("from"), url.searchParams.get("to"));
    return json(hasClinicCapability(actor, "patient_payments.received.read") ? report : { ...report, received: [] }, request, env);
  }
  if (request.method === "GET" && url.pathname === "/v1/patient-product-sales/products") {
    requireClinicCapability(actor, "patient_product_sales.read");
    return json({ products: await listPatientSaleProducts(actor) }, request, env);
  }
  if (request.method === "GET" && url.pathname === "/v1/patient-product-sales") {
    requireClinicCapability(actor, "patient_product_sales.read");
    return json({ sales: await readPatientProductSales(actor, url.searchParams.get("from"), url.searchParams.get("to")) }, request, env);
  }
  if (request.method === "GET" && productSaleMatch) {
    requireClinicCapability(actor, "patient_billing_ledger.read");
    return json({ sales: await readPatientProductSalesForPatient(actor, productSaleMatch[1]) }, request, env);
  }
  if (request.method === "GET" && ledgerMatch) {
    requireClinicCapability(actor, "patient_billing_ledger.read");
    return json({ ledger: await readPatientLedger(actor, ledgerMatch[1], url.searchParams.get("month"), url.searchParams.get("cursor")) }, request, env);
  }
  if (request.method === "GET" && paymentCorrectionHistoryMatch) {
    requireClinicCapability(actor, "patient_billing_ledger.read");
    return json({ history: await readPatientPaymentCorrectionHistory(actor, paymentCorrectionHistoryMatch[1]) }, request, env);
  }
  if (request.method === "POST" && paymentMatch) {
    requireClinicCapability(actor, "patient_payments.collect");
    const input = parsePatientPaymentInput(await patientBody(request));
    if (input.patientId !== paymentMatch[1]) throw new PatientCareError(422, "invalid_patient_input", "The payment patient does not match the URL.");
    const payment = await runPatientCommand(actor, "clinic.patient_payment.create", patientCommandKey(request), input, (safety) => recordPatientPayment(actor, input, safety));
    return json({ payment }, request, env, 201);
  }
  if (request.method === "POST" && productSaleMatch) {
    requireClinicCapability(actor, "patient_product_sales.create");
    const input = parsePatientProductSaleInput(await patientBody(request));
    if (input.patientId !== productSaleMatch[1]) throw new PatientCareError(422, "invalid_patient_input", "The sale patient does not match the URL.");
    const sale = await runPatientCommand(actor, "clinic.patient_product_sale.create", patientCommandKey(request), input, (safety) => recordPatientProductSale(actor, input, safety));
    return json({ sale }, request, env, 201);
  }
  if (request.method === "POST" && productSaleCorrectionMatch) {
    requireClinicCapability(actor, "patient_product_sales.correct");
    const input = parsePatientProductSaleCorrectionInput(await patientBody(request));
    const correction = await runPatientCommand(actor, "clinic.patient_product_sale.correct", patientCommandKey(request), { saleId: productSaleCorrectionMatch[1], ...input }, (safety) => correctPatientProductSale(actor, productSaleCorrectionMatch[1], input, safety));
    return json({ correction }, request, env, 201);
  }
  if (request.method === "POST" && paymentCorrectionMatch) {
    requireClinicCapability(actor, "patient_payments.correct");
    const input = parsePatientPaymentCorrectionInput(await patientBody(request));
    const correction = await runPatientCommand(actor, "clinic.patient_payment.correct", patientCommandKey(request), { paymentId: paymentCorrectionMatch[1], ...input }, (safety) => correctPatientPayment(actor, paymentCorrectionMatch[1], input, safety));
    return json({ correction }, request, env, 201);
  }
  if (request.method === "POST" && correctionMatch) {
    requireClinicCapability(actor, "finance.manage");
    const input = parsePatientLedgerCorrectionInput(await patientBody(request));
    const correction = await runPatientCommand(actor, "clinic.patient_ledger.correct", patientCommandKey(request), { ledgerEntryId: correctionMatch[1], ...input }, (safety) => correctPatientLedgerEntry(actor, correctionMatch[1], input, safety));
    return json({ correction }, request, env, 201);
  }
  if (request.method === "POST" && reversalMatch) {
    requireClinicCapability(actor, "finance.manage");
    const input = parsePatientLedgerReversalInput(await patientBody(request));
    const reversal = await runPatientCommand(actor, "clinic.patient_ledger.reverse", patientCommandKey(request), { ledgerEntryId: reversalMatch[1], ...input }, (safety) => reversePatientLedgerEntry(actor, reversalMatch[1], input, safety));
    return json({ reversal }, request, env, 201);
  }
  return null;
}
import type { TenantBoundEnv } from "../../../shared/env";
import { json } from "../../../shared/http";
import { hasClinicCapability, requireClinicCapability } from "../../auth/clinicAccess";
import { correctPatientLedgerEntry, correctPatientPayment, correctPatientProductSale, listPatientSaleProducts, parsePatientPaymentCorrectionInput, parsePatientLedgerCorrectionInput, parsePatientLedgerReversalInput, parsePatientPaymentInput, parsePatientProductSaleCorrectionInput, parsePatientProductSaleInput, PatientCareError, readPatientLedger, readPatientPaymentCorrectionHistory, readPatientPayments, readPatientProductSales, readPatientProductSalesForPatient, recordPatientPayment, recordPatientProductSale, reversePatientLedgerEntry } from "../internal/patientCare.service";
import { patientBody, patientCommandKey, runPatientCommand, type PatientActor } from "../internal/patientCareHttp";
