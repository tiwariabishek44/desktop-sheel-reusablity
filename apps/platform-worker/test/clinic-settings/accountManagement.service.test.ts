import { describe, expect, it, vi } from "vitest";
import { canonicalClinicLoginEmail, changeClinicUserPassword, createClinicUser, listClinicUsers, parseClinicProfileUpdate, readClinicProfile, updateClinicProfile } from "../../src/clinic/clinic-settings/accountManagement.service";

const profileRow = { clinic_display_name: "Sajilo Dental", legal_name: null, address: "Kathmandu", phone: "9800000000", email: "clinic@example.test", timezone: "Asia/Kathmandu", currency: "NPR", patient_number_prefix: "SD", row_version: 3 };
const clinicDatabase = { prepare: vi.fn(() => ({ first: vi.fn().mockResolvedValue(profileRow) })) };
const actor = { firebaseUid: "firebase-admin", clinicUserId: "11111111-1111-4111-8111-111111111111", displayName: "Clinic Admin", role: "admin", tenantId: "22222222-2222-4222-8222-222222222222", clinicDatabase } as never;
const command = { idempotencyKey: "account-command-001", requestId: "request-001" };

describe("account management service", () => {
  it("generates clinic login emails with the Super Admin convention", () => {
    expect(canonicalClinicLoginEmail("Dr Rani Kanta")).toBe("dr-rani-kanta@sphirontech.com");
    expect(canonicalClinicLoginEmail("dr-rani-kanta@sphirontech.com")).toBe("dr-rani-kanta@sphirontech.com");
    expect(() => canonicalClinicLoginEmail("rani@example.com")).toThrow("without an email domain");
    expect(() => canonicalClinicLoginEmail("---")).toThrow("letters or numbers");
  });

  it("parses a bounded, versioned clinic profile update", () => {
    expect(parseClinicProfileUpdate({ displayName: "Sajilo Dental", legalName: "Sajilo Dental Pvt Ltd", address: "Kathmandu", phone: "9800000000", email: "CLINIC@example.test", timezone: "Asia/Kathmandu", currency: "NPR", patientNumberPrefix: "sd", expectedRowVersion: 3 })).toMatchObject({ displayName: "Sajilo Dental", email: "clinic@example.test", patientNumberPrefix: "SD", expectedRowVersion: 3 });
    expect(() => parseClinicProfileUpdate({ displayName: "Clinic", timezone: "Asia/Kathmandu", currency: "NPR", patientNumberPrefix: "not valid!", expectedRowVersion: 1 })).toThrow("patientNumberPrefix");
  });

  it("reads the singleton profile only through the resolved clinic database", async () => {
    await expect(readClinicProfile(actor)).resolves.toEqual({ displayName: "Sajilo Dental", legalName: null, address: "Kathmandu", phone: "9800000000", email: "clinic@example.test", timezone: "Asia/Kathmandu", currency: "NPR", patientNumberPrefix: "SD", rowVersion: 3 });
    expect(clinicDatabase.prepare).toHaveBeenCalledWith(expect.stringContaining("FROM clinic_profile WHERE id = 1"));
  });

  it("denies clinic-profile and login-user administration to non-admin clinic roles", async () => {
    const doctor = { ...actor, role: "doctor" } as never;
    const update = parseClinicProfileUpdate({ displayName: "Clinic", legalName: null, address: null, phone: null, email: null, timezone: "Asia/Kathmandu", currency: "NPR", patientNumberPrefix: "SD", expectedRowVersion: 1 });
    await expect(updateClinicProfile(doctor, update, command)).rejects.toMatchObject({ status: 403, code: "clinic_access_denied" });
    await expect(listClinicUsers(doctor, {} as never)).rejects.toMatchObject({ status: 403, code: "clinic_access_denied" });
    await expect(createClinicUser(doctor, {} as never, {}, command)).rejects.toMatchObject({ status: 403, code: "clinic_access_denied" });
    await expect(changeClinicUserPassword(doctor, {} as never, "33333333-3333-4333-8333-333333333333", { password: "safe-password" }, command)).rejects.toMatchObject({ status: 403, code: "clinic_access_denied" });
  });
});
