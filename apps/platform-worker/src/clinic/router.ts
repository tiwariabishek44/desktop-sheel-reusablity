import { getClinicSession } from "./auth/clinicAuth.controller";
import { workspaceRoleRoute } from "./auth/workspaceRole.controller";
import { getClinicBrandingLogo } from "./branding/clinicBranding.controller";
import { staffDocumentsRoute } from "./staff/staffDocuments.controller";
import { getStaff, getStaffClinicalWork, getStaffDoctorProfileMatch, getStaffList, getStaffReferences, patchStaff, postStaff } from "./staff/staff.controller";
import { getProductList, patchProduct, postProduct } from "./finance/products/products.controller";
import { getSupplierList, getSupplierStatement, patchSupplier, postSupplier } from "./finance/suppliers/suppliers.controller";
import { getOperatingExpenseList, postOperatingExpense, postOperatingExpenseCorrection, postOperatingExpenseVoid } from "./finance/operating-expenses/operatingExpenses.controller";
import { getPurchaseList, postPurchase, postPurchaseCorrection, postPurchaseVoid } from "./finance/purchases/purchases.controller";
import { getSupplierPayments, postSupplierPayment, postSupplierPaymentCorrection, postSupplierPaymentVoid } from "./finance/supplier-payments/supplierPayments.controller";
import { getSalaryPayouts, postSalaryPayout, postSalaryPayoutCorrection, postSalaryPayoutVoid } from "./finance/salary-payouts/salaryPayouts.controller";
import { getTransactionRecord } from "./finance/transaction-record/transactionRecord.controller";
import { getActiveMoneyAccounts, getMoneyAccounts, getMoneyAccountStatement, patchMoneyAccount, postMoneyAccount, postMoneyTransfer, postMoneyTransferVoid } from "./finance/money-accounts/moneyAccounts.controller";
import { treatmentProtocolsRoute } from "./treatment-protocols/treatmentProtocols.controller";
import { patientCareRoute } from "./patients/internal/patientCare.controller";
import { patientMediaRoute } from "./patients/media/patientMedia.controller";
import { clinicPatientIntakeLinkRoute } from "./patients/intake/patientIntake.controller";
import { getLabOrderList, patchLabOrder, postLabOrder, postLabOrderAssignment, postLabRequest } from "./labs/labOrders.controller";
import { appointmentsRoute } from "./appointments/appointments.controller";
import { calendarTasksRoute } from "./calendar/calendarTasks.controller";
import { accountManagementRoute } from "./clinic-settings/accountManagement.controller";
import { isPatientRegistrationRoute } from "./patients/registration/registration.routes";
import { isPatientRecordsRoute } from "./patients/records/records.routes";
import { isPatientChartsRoute } from "./patients/charts/charts.routes";
import { isPatientPrescriptionsRoute } from "./patients/prescriptions/prescriptions.routes";
import { isPatientNotesRoute } from "./patients/notes/notes.routes";
import { isPatientBillingRoute } from "./patients/billing/billing.routes";
import { isWorkEntryRoute } from "./work-entry/workEntry.routes";
import { isFollowUpsRoute } from "./follow-ups/followUps.routes";
import { isTreatmentProgressRoute } from "./treatment-progress/treatmentProgress.routes";
import type { TenantBoundEnv } from "../shared/env";
import { fail } from "../shared/http";

export async function clinicRoute(request: Request, env: TenantBoundEnv): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (pathname === "/v1/clinic/patient-intake-link") return clinicPatientIntakeLinkRoute(request, env);
  if (request.method === "GET" && pathname === "/v1/me") return getClinicSession(request, env);
  if (pathname === "/v1/clinic/workspace-role") return workspaceRoleRoute(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/branding/logo/view") return getClinicBrandingLogo(request, env);
  if (request.method === "GET" && pathname === "/v1/clinic/staff") return getStaffList(request, env);
  if (request.method === "GET" && pathname === "/v1/clinic/staff-references") return getStaffReferences(request, env);
  if (request.method === "GET" && pathname === "/v1/clinic/staff/doctor-profile-match") return getStaffDoctorProfileMatch(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/staff") return postStaff(request, env);
  const staffClinicalWorkMatch = pathname.match(/^\/v1\/clinic\/staff\/([0-9a-f-]{36})\/clinical-work$/i);
  if (staffClinicalWorkMatch) {
    if (request.method === "GET") return getStaffClinicalWork(request, env, staffClinicalWorkMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const staffMatch = pathname.match(/^\/v1\/clinic\/staff\/([^/]+)$/);
  if (staffMatch) {
    if (request.method === "GET") return getStaff(request, env, staffMatch[1]);
    if (request.method === "PATCH") return patchStaff(request, env, staffMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (pathname.startsWith("/v1/clinic/staff/") && pathname.includes("/documents")) return staffDocumentsRoute(request, env);
  if (request.method === "GET" && pathname === "/v1/clinic/products") return getProductList(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/products") return postProduct(request, env);
  const productMatch = pathname.match(/^\/v1\/clinic\/products\/([^/]+)$/);
  if (productMatch) {
    if (request.method === "PATCH") return patchProduct(request, env, productMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/clinic/suppliers") return getSupplierList(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/suppliers") return postSupplier(request, env);
  const supplierMatch = pathname.match(/^\/v1\/clinic\/suppliers\/([^/]+)$/);
  if (supplierMatch) {
    if (request.method === "PATCH") return patchSupplier(request, env, supplierMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const supplierStatementMatch = pathname.match(/^\/v1\/clinic\/suppliers\/([^/]+)\/statement$/);
  if (supplierStatementMatch) {
    if (request.method === "GET") return getSupplierStatement(request, env, supplierStatementMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/clinic/operating-expenses") return getOperatingExpenseList(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/operating-expenses") return postOperatingExpense(request, env);
  const operatingExpenseVoidMatch = pathname.match(/^\/v1\/clinic\/operating-expenses\/([^/]+)\/void$/);
  if (operatingExpenseVoidMatch) {
    if (request.method === "POST") return postOperatingExpenseVoid(request, env, operatingExpenseVoidMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const operatingExpenseCorrectionMatch = pathname.match(/^\/v1\/clinic\/operating-expenses\/([^/]+)\/correct$/);
  if (operatingExpenseCorrectionMatch) {
    if (request.method === "POST") return postOperatingExpenseCorrection(request, env, operatingExpenseCorrectionMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/clinic/purchases") return getPurchaseList(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/purchases") return postPurchase(request, env);
  const purchaseVoidMatch = pathname.match(/^\/v1\/clinic\/purchases\/([^/]+)\/void$/);
  if (purchaseVoidMatch) {
    if (request.method === "POST") return postPurchaseVoid(request, env, purchaseVoidMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const purchaseCorrectionMatch = pathname.match(/^\/v1\/clinic\/purchases\/([^/]+)\/correct$/);
  if (purchaseCorrectionMatch) {
    if (request.method === "POST") return postPurchaseCorrection(request, env, purchaseCorrectionMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/clinic/supplier-payments") return getSupplierPayments(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/supplier-payments") return postSupplierPayment(request, env);
  const supplierPaymentVoidMatch = pathname.match(/^\/v1\/clinic\/supplier-payments\/([^/]+)\/void$/);
  if (supplierPaymentVoidMatch) {
    if (request.method === "POST") return postSupplierPaymentVoid(request, env, supplierPaymentVoidMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const supplierPaymentCorrectionMatch = pathname.match(/^\/v1\/clinic\/supplier-payments\/([^/]+)\/correct$/);
  if (supplierPaymentCorrectionMatch) {
    if (request.method === "POST") return postSupplierPaymentCorrection(request, env, supplierPaymentCorrectionMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/clinic/salary-payouts") return getSalaryPayouts(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/salary-payouts") return postSalaryPayout(request, env);
  const salaryPayoutVoidMatch = pathname.match(/^\/v1\/clinic\/salary-payouts\/([^/]+)\/void$/);
  if (salaryPayoutVoidMatch) {
    if (request.method === "POST") return postSalaryPayoutVoid(request, env, salaryPayoutVoidMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const salaryPayoutCorrectionMatch = pathname.match(/^\/v1\/clinic\/salary-payouts\/([^/]+)\/correct$/);
  if (salaryPayoutCorrectionMatch) {
    if (request.method === "POST") return postSalaryPayoutCorrection(request, env, salaryPayoutCorrectionMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/clinic/money-accounts/active") return getActiveMoneyAccounts(request, env);
  if (request.method === "GET" && pathname === "/v1/clinic/money-accounts") return getMoneyAccounts(request, env);
  if (request.method === "POST" && pathname === "/v1/clinic/money-accounts") return postMoneyAccount(request, env);
  const moneyAccountStatementMatch = pathname.match(/^\/v1\/clinic\/money-accounts\/([0-9a-f-]{36})\/statement$/i);
  if (moneyAccountStatementMatch) {
    if (request.method === "GET") return getMoneyAccountStatement(request, env, moneyAccountStatementMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const moneyAccountMatch = pathname.match(/^\/v1\/clinic\/money-accounts\/([0-9a-f-]{36})$/i);
  if (moneyAccountMatch) {
    if (request.method === "PATCH") return patchMoneyAccount(request, env, moneyAccountMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "POST" && pathname === "/v1/clinic/money-transfers") return postMoneyTransfer(request, env);
  const moneyTransferVoidMatch = pathname.match(/^\/v1\/clinic\/money-transfers\/([0-9a-f-]{36})\/void$/i);
  if (moneyTransferVoidMatch) {
    if (request.method === "POST") return postMoneyTransferVoid(request, env, moneyTransferVoidMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  if (request.method === "GET" && pathname === "/v1/clinic/transaction-record") return getTransactionRecord(request, env);
  if (request.method === "GET" && pathname === "/v1/lab-orders") return getLabOrderList(request, env);
  if (request.method === "POST" && pathname === "/v1/lab-orders") return postLabOrder(request, env);
  if (request.method === "POST" && pathname === "/v1/lab-requests") return postLabRequest(request, env);
  const labOrderAssignmentMatch = pathname.match(/^\/v1\/lab-orders\/([0-9a-f-]{36})\/assign$/i);
  if (labOrderAssignmentMatch && request.method === "POST") return postLabOrderAssignment(request, env, labOrderAssignmentMatch[1]);
  const labOrderMatch = pathname.match(/^\/v1\/lab-orders\/([0-9a-f-]{36})$/i);
  if (labOrderMatch) {
    if (request.method === "PATCH") return patchLabOrder(request, env, labOrderMatch[1]);
    return fail(request, env, 405, "method_not_allowed", "Method not allowed.");
  }
  const patientLabOrdersMatch = pathname.match(/^\/v1\/patients\/([0-9a-f-]{36})\/lab-orders$/i);
  if (patientLabOrdersMatch && request.method === "GET") return getLabOrderList(request, env, patientLabOrdersMatch[1]);
  if (pathname === "/v1/treatment-protocols" || pathname.startsWith("/v1/treatment-protocols/")) return treatmentProtocolsRoute(request, env);
  if (pathname === "/v1/appointments" || pathname === "/v1/appointments/summary" || /^\/v1\/appointments\/[0-9a-f-]{36}(?:\/status)?$/i.test(pathname)) return appointmentsRoute(request, env);
  if (pathname === "/v1/calendar-tasks" || /^\/v1\/calendar-tasks\/[0-9a-f-]{36}(?:\/archive)?$/i.test(pathname)) return calendarTasksRoute(request, env);
  if (pathname === "/v1/clinic/profile" || pathname === "/v1/clinic/users" || /^\/v1\/clinic\/users\/[0-9a-f-]{36}(?:\/password)?$/i.test(pathname)) return accountManagementRoute(request, env);
  if (pathname === "/v1/patient-media/upload-intents" || /^\/v1\/patient-media\/[0-9a-f-]{36}\/(content|finalise|view|withdraw|replace)$/i.test(pathname) || /^\/v1\/patients\/[0-9a-f-]{36}\/media$/i.test(pathname)) return patientMediaRoute(request, env);
  if (
    isPatientRegistrationRoute(pathname)
    || isPatientRecordsRoute(pathname)
    || isPatientChartsRoute(pathname)
    || isPatientPrescriptionsRoute(pathname)
    || isPatientNotesRoute(pathname)
    || isPatientBillingRoute(pathname)
    || isWorkEntryRoute(pathname)
    || isFollowUpsRoute(pathname)
    || isTreatmentProgressRoute(pathname)
  ) return patientCareRoute(request, env);
  return null;
}
