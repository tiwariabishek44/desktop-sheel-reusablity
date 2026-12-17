import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const staff = vi.hoisted(() => ({ list: vi.fn(), references: vi.fn(), clinicalWork: vi.fn() }));

vi.mock("../../src/clinic/auth/clinicAuth.service", () => ({ resolveClinicActor: clinicAuth.resolve }));
vi.mock("../../src/clinic/staff/staff.service", () => ({
  StaffDomainError: class StaffDomainError extends Error {
    constructor(readonly status: 404 | 409 | 422, readonly code: string, message: string) { super(message); }
  },
  listStaff: staff.list,
  listStaffClinicalWork: staff.clinicalWork,
  listStaffReferences: staff.references,
}));

import { getStaffClinicalWork, getStaffList, getStaffReferences } from "../../src/clinic/staff/staff.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const admin = { clinicUserId: "admin-a", role: "admin", clinicDatabase: {} };
const doctor = { clinicUserId: "doctor-a", role: "doctor", clinicDatabase: {} };
const reference = { staffId: "11111111-1111-4111-8111-111111111111", fullName: "Dr Sita", staffType: "doctor", jobTitle: "Dentist", status: "active" };

describe("staff access routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    staff.list.mockResolvedValue([{ ...reference, baseSalaryAmount: 50_000 }]);
    staff.references.mockResolvedValue([reference]);
  });

  it("keeps the full staff directory admin-only", async () => {
    clinicAuth.resolve.mockResolvedValue(doctor);
    const denied = await getStaffList(new Request("https://api.test/v1/clinic/staff", { headers: { authorization: "Bearer valid" } }), env);
    expect(denied.status).toBe(403);
    expect(staff.list).not.toHaveBeenCalled();

    clinicAuth.resolve.mockResolvedValue(admin);
    const allowed = await getStaffList(new Request("https://api.test/v1/clinic/staff", { headers: { authorization: "Bearer valid" } }), env);
    expect(allowed.status).toBe(200);
    expect(staff.list).toHaveBeenCalledWith(admin);
  });

  it("provides doctors a narrow clinical staff reference without salary data", async () => {
    clinicAuth.resolve.mockResolvedValue(doctor);
    const response = await getStaffReferences(new Request("https://api.test/v1/clinic/staff-references", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ staff: [reference] });
    expect(staff.references).toHaveBeenCalledWith(doctor);
  });

  it("keeps staff clinical-work reporting inside staff management access", async () => {
    clinicAuth.resolve.mockResolvedValue(doctor);
    const denied = await getStaffClinicalWork(new Request(`https://api.test/v1/clinic/staff/${reference.staffId}/clinical-work`, { headers: { authorization: "Bearer valid" } }), env, reference.staffId);
    expect(denied.status).toBe(403);
    expect(staff.clinicalWork).not.toHaveBeenCalled();

    clinicAuth.resolve.mockResolvedValue(admin);
    staff.clinicalWork.mockResolvedValue([{ stageId: "stage-a" }]);
    const allowed = await getStaffClinicalWork(new Request(`https://api.test/v1/clinic/staff/${reference.staffId}/clinical-work?startDate=2026-09-01&endDate=2026-09-30`, { headers: { authorization: "Bearer valid" } }), env, reference.staffId);
    expect(allowed.status).toBe(200);
    await expect(allowed.json()).resolves.toEqual({ work: [{ stageId: "stage-a" }] });
    expect(staff.clinicalWork).toHaveBeenCalledWith(admin, reference.staffId, { startDate: "2026-09-01", endDate: "2026-09-30" });
  });
});
