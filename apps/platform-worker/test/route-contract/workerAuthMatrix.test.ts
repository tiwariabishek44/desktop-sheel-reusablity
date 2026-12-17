import { describe, expect, it } from "vitest";
import worker from "../../src/index";

const id = "11111111-1111-4111-8111-111111111111";
const id2 = "22222222-2222-4222-8222-222222222222";

const env = {
  APP_ENV: "cloudfare-staging",
  FIREBASE_PROJECT_ID: "test-project",
  FIREBASE_WEB_API_KEY: "test-web-key",
  ALLOWED_ORIGINS: "http://localhost:3000",
  CONTROL_DB: {},
  PRIVATE_BUCKET: {},
} as never;

type ProtectedRoute = readonly [method: string, path: string, errorCode: "clinic_auth_required" | "platform_auth_required" | "doctor_auth_required"];

/**
 * This is deliberately an executable routing inventory, not a documentation
 * sample. A missing route dispatch would produce 404/405 before auth and fail
 * the matrix, which catches controller paths that were implemented but never
 * made reachable by the Worker entry point.
 */
const protectedRoutes: readonly ProtectedRoute[] = [
  ["GET", "/v1/me", "clinic_auth_required"],
  ["POST", "/v1/clinic/branding/logo/view", "clinic_auth_required"],
  ["GET", "/v1/clinic/staff", "clinic_auth_required"], ["POST", "/v1/clinic/staff", "clinic_auth_required"], ["GET", "/v1/clinic/staff-references", "clinic_auth_required"],
  ["GET", `/v1/clinic/staff/${id}`, "clinic_auth_required"], ["PATCH", `/v1/clinic/staff/${id}`, "clinic_auth_required"],
  ["GET", `/v1/clinic/staff/${id}/clinical-work`, "clinic_auth_required"],
  ["GET", `/v1/clinic/staff/${id}/documents`, "clinic_auth_required"], ["POST", `/v1/clinic/staff/${id}/documents`, "clinic_auth_required"],
  ["PUT", `/v1/clinic/staff/${id}/documents/${id2}/content`, "clinic_auth_required"], ["POST", `/v1/clinic/staff/${id}/documents/${id2}/finalise`, "clinic_auth_required"],
  ["POST", `/v1/clinic/staff/${id}/documents/${id2}/download`, "clinic_auth_required"], ["POST", `/v1/clinic/staff/${id}/documents/${id2}/withdraw`, "clinic_auth_required"],
  ["GET", "/v1/clinic/products", "clinic_auth_required"], ["POST", "/v1/clinic/products", "clinic_auth_required"], ["PATCH", `/v1/clinic/products/${id}`, "clinic_auth_required"],
  ["GET", "/v1/clinic/suppliers", "clinic_auth_required"], ["POST", "/v1/clinic/suppliers", "clinic_auth_required"], ["PATCH", `/v1/clinic/suppliers/${id}`, "clinic_auth_required"], ["GET", `/v1/clinic/suppliers/${id}/statement`, "clinic_auth_required"],
  ["GET", "/v1/clinic/operating-expenses", "clinic_auth_required"], ["POST", "/v1/clinic/operating-expenses", "clinic_auth_required"], ["POST", `/v1/clinic/operating-expenses/${id}/void`, "clinic_auth_required"], ["POST", `/v1/clinic/operating-expenses/${id}/correct`, "clinic_auth_required"],
  ["GET", "/v1/clinic/purchases", "clinic_auth_required"], ["POST", "/v1/clinic/purchases", "clinic_auth_required"], ["POST", `/v1/clinic/purchases/${id}/void`, "clinic_auth_required"], ["POST", `/v1/clinic/purchases/${id}/correct`, "clinic_auth_required"],
  ["GET", "/v1/clinic/supplier-payments", "clinic_auth_required"], ["POST", "/v1/clinic/supplier-payments", "clinic_auth_required"], ["POST", `/v1/clinic/supplier-payments/${id}/void`, "clinic_auth_required"], ["POST", `/v1/clinic/supplier-payments/${id}/correct`, "clinic_auth_required"],
  ["GET", "/v1/clinic/salary-payouts", "clinic_auth_required"], ["POST", "/v1/clinic/salary-payouts", "clinic_auth_required"], ["POST", `/v1/clinic/salary-payouts/${id}/void`, "clinic_auth_required"], ["POST", `/v1/clinic/salary-payouts/${id}/correct`, "clinic_auth_required"],
  ["GET", "/v1/clinic/transaction-record", "clinic_auth_required"],
  ["GET", "/v1/clinic/money-accounts/active", "clinic_auth_required"], ["GET", "/v1/clinic/money-accounts", "clinic_auth_required"], ["POST", "/v1/clinic/money-accounts", "clinic_auth_required"],
  ["GET", `/v1/clinic/money-accounts/${id}/statement`, "clinic_auth_required"], ["PATCH", `/v1/clinic/money-accounts/${id}`, "clinic_auth_required"],
  ["POST", "/v1/clinic/money-transfers", "clinic_auth_required"], ["POST", `/v1/clinic/money-transfers/${id}/void`, "clinic_auth_required"],
  ["GET", "/v1/lab-orders", "clinic_auth_required"], ["POST", "/v1/lab-orders", "clinic_auth_required"], ["PATCH", `/v1/lab-orders/${id}`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/lab-orders`, "clinic_auth_required"],
  ["GET", "/v1/treatment-protocols", "clinic_auth_required"], ["POST", "/v1/treatment-protocols", "clinic_auth_required"], ["GET", `/v1/treatment-protocols/${id}`, "clinic_auth_required"], ["PUT", `/v1/treatment-protocols/${id}`, "clinic_auth_required"],
  ["GET", "/v1/appointments", "clinic_auth_required"], ["GET", "/v1/appointments/summary?today=2026-10-03", "clinic_auth_required"], ["POST", "/v1/appointments", "clinic_auth_required"], ["PATCH", `/v1/appointments/${id}`, "clinic_auth_required"], ["POST", `/v1/appointments/${id}/status`, "clinic_auth_required"],
  ["GET", "/v1/calendar-tasks?from=2026-01-01&to=2026-01-31", "clinic_auth_required"], ["POST", "/v1/calendar-tasks", "clinic_auth_required"], ["PATCH", `/v1/calendar-tasks/${id}`, "clinic_auth_required"], ["POST", `/v1/calendar-tasks/${id}/archive`, "clinic_auth_required"],
  ["GET", "/v1/clinic/profile", "clinic_auth_required"], ["PATCH", "/v1/clinic/profile", "clinic_auth_required"], ["GET", "/v1/clinic/users", "clinic_auth_required"], ["POST", "/v1/clinic/users", "clinic_auth_required"], ["PATCH", `/v1/clinic/users/${id}`, "clinic_auth_required"], ["POST", `/v1/clinic/users/${id}/password`, "clinic_auth_required"],
  ["GET", "/v1/patients", "clinic_auth_required"], ["POST", "/v1/patient-intakes", "clinic_auth_required"], ["POST", "/v1/clinical-work/finalise", "clinic_auth_required"], ["GET", "/v1/work-entry/cases", "clinic_auth_required"], ["GET", "/v1/chief-complaints/22222222-2222-4222-8222-222222222222/work-entry/context", "clinic_auth_required"], ["GET", "/v1/treatment-progress", "clinic_auth_required"], ["GET", "/v1/patient-payments", "clinic_auth_required"],
  ["GET", `/v1/patients/${id}/core`, "clinic_auth_required"], ["PUT", `/v1/patients/${id}/profile`, "clinic_auth_required"], ["POST", `/v1/patients/${id}/complaints`, "clinic_auth_required"], ["POST", `/v1/patients/${id}/cases`, "clinic_auth_required"], ["POST", `/v1/patients/${id}/payments`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/ledger`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/follow-ups`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/treatment-plans`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/prescriptions`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/notes`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/timeline`, "clinic_auth_required"],
  ["GET", `/v1/patients/${id}/odontogram`, "clinic_auth_required"], ["PUT", `/v1/patients/${id}/odontogram`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/periodontal-chart`, "clinic_auth_required"], ["PUT", `/v1/patients/${id}/periodontal-chart`, "clinic_auth_required"], ["GET", `/v1/patients/${id}/canal-measurements`, "clinic_auth_required"], ["POST", `/v1/patients/${id}/canal-measurements`, "clinic_auth_required"],
  ["GET", `/v1/patients/${id}/media`, "clinic_auth_required"], ["POST", "/v1/patient-media/upload-intents", "clinic_auth_required"], ["PUT", `/v1/patient-media/${id}/content`, "clinic_auth_required"], ["POST", `/v1/patient-media/${id}/finalise`, "clinic_auth_required"], ["POST", `/v1/patient-media/${id}/view`, "clinic_auth_required"], ["POST", `/v1/patient-media/${id}/withdraw`, "clinic_auth_required"], ["POST", `/v1/patient-media/${id}/replace`, "clinic_auth_required"],
  ["POST", "/v1/prescriptions", "clinic_auth_required"], ["POST", `/v1/prescriptions/${id}/withdraw`, "clinic_auth_required"], ["POST", `/v1/prescriptions/${id}/correct`, "clinic_auth_required"], ["POST", "/v1/patient-notes", "clinic_auth_required"], ["POST", `/v1/patient-notes/${id}/withdraw`, "clinic_auth_required"],
  ["POST", `/v1/patient-ledger/${id}/correct`, "clinic_auth_required"], ["POST", `/v1/patient-ledger/${id}/reverse`, "clinic_auth_required"],
  ["GET", "/v1/follow-ups", "clinic_auth_required"], ["POST", "/v1/follow-ups", "clinic_auth_required"], ["POST", `/v1/follow-ups/${id}/contact-events`, "clinic_auth_required"], ["PATCH", `/v1/follow-ups/${id}/toggle`, "clinic_auth_required"], ["PATCH", `/v1/follow-ups/${id}/schedule`, "clinic_auth_required"], ["PATCH", `/v1/follow-ups/${id}`, "clinic_auth_required"], ["POST", `/v1/follow-ups/${id}/caught`, "clinic_auth_required"], ["POST", `/v1/follow-ups/${id}/cancel`, "clinic_auth_required"],
  ["GET", `/v1/chief-complaints/${id}/work-entry`, "clinic_auth_required"], ["PUT", `/v1/chief-complaints/${id}/work-entry`, "clinic_auth_required"], ["POST", `/v1/chief-complaints/${id}/status`, "clinic_auth_required"], ["POST", `/v1/chief-complaints/${id}/treatment-protocols`, "clinic_auth_required"], ["POST", `/v1/chief-complaints/${id}/treatment-protocols/${id2}/cancel`, "clinic_auth_required"], ["POST", `/v1/chief-complaints/${id}/treatment-protocols/${id2}/stages`, "clinic_auth_required"], ["POST", `/v1/chief-complaints/${id}/treatment-protocols/${id2}/stages/${id}/cancel`, "clinic_auth_required"], ["POST", `/v1/chief-complaints/${id}/reopen`, "clinic_auth_required"], ["POST", `/v1/chief-complaints/${id}/complete`, "clinic_auth_required"],
  ["GET", "/v1/platform/session", "platform_auth_required"], ["GET", "/v1/platform/tenants", "platform_auth_required"], ["POST", "/v1/platform/tenants", "platform_auth_required"], ["GET", `/v1/platform/tenants/${id}`, "platform_auth_required"], ["POST", `/v1/platform/tenants/${id}/provision`, "platform_auth_required"], ["POST", `/v1/platform/tenants/${id}/logo`, "platform_auth_required"], ["GET", `/v1/platform/tenants/${id}/commercial-summary`, "platform_auth_required"],
  ["GET", "/v1/platform/trials", "platform_auth_required"], ["POST", "/v1/platform/trials", "platform_auth_required"], ["GET", `/v1/platform/trials/${id}`, "platform_auth_required"], ["POST", `/v1/platform/trials/${id}/extend`, "platform_auth_required"], ["POST", `/v1/platform/trials/${id}/convert`, "platform_auth_required"], ["POST", `/v1/platform/trials/${id}/cancel`, "platform_auth_required"],
  ["GET", "/v1/platform/leads", "platform_auth_required"], ["POST", "/v1/platform/leads", "platform_auth_required"], ["PATCH", `/v1/platform/leads/${id}`, "platform_auth_required"], ["GET", "/v1/platform/billing", "platform_auth_required"], ["POST", "/v1/platform/billing", "platform_auth_required"], ["GET", `/v1/platform/billing/${id}`, "platform_auth_required"], ["PATCH", `/v1/platform/billing/${id}`, "platform_auth_required"], ["GET", "/v1/platform/domains", "platform_auth_required"], ["POST", "/v1/platform/domains", "platform_auth_required"], ["GET", `/v1/platform/domains/${id}`, "platform_auth_required"], ["PATCH", `/v1/platform/domains/${id}`, "platform_auth_required"], ["GET", "/v1/platform/dashboard", "platform_auth_required"], ["GET", "/v1/platform/backup-health", "platform_auth_required"],
  ["GET", "/v1/doctor/profile", "doctor_auth_required"], ["GET", "/v1/doctor/clinics", "doctor_auth_required"], ["GET", "/v1/doctor/schedule", "doctor_auth_required"],
  ["GET", "/v1/doctor/cases", "doctor_auth_required"], ["GET", `/v1/doctor/cases/${id}`, "doctor_auth_required"],
  ["GET", "/v1/doctor/patients", "doctor_auth_required"], ["GET", `/v1/doctor/patients/${id}`, "doctor_auth_required"],
  ["GET", "/v1/doctor/earnings", "doctor_auth_required"],
];

describe("Worker active endpoint authentication matrix", () => {
  it("keeps health public", async () => {
    const response = await worker.fetch(new Request("https://api.test/health"), env);
    expect(response.status).toBe(200);
    expect(response.headers.get("server-timing")).toMatch(/^total;dur=\d+\.\d$/);
    expect(response.headers.get("x-sajilo-dental-request-id")).toMatch(/^[0-9a-f-]{36}$/i);
    await expect(response.json()).resolves.toMatchObject({ service: "sajilo-dental-platform-api", status: "ok" });
  });

  it.each(protectedRoutes)("dispatches %s %s to a protected handler", async (method, path, errorCode) => {
    const response = await worker.fetch(new Request(`https://api.test${path}`, { method }), env);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: { code: errorCode } });
  });
});
