import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  find: vi.fn(),
  receipt: vi.fn(),
  insertSafety: vi.fn(),
  list: vi.fn(),
  clinicalWork: vi.fn(),
  updateSafety: vi.fn(),
  findActiveDoctorProfileByEmail: vi.fn(),
  findActiveDoctorProfileByIdAndEmail: vi.fn(),
  findActiveDoctorStaffLink: vi.fn(),
  changeDoctorStaffLink: vi.fn(),
}));

vi.mock("../../src/clinic/staff/staff.repository", () => ({
  findStaffProfile: repository.find,
  findStaffCommandReceipt: repository.receipt,
  findActiveDoctorProfileByEmail: repository.findActiveDoctorProfileByEmail,
  findActiveDoctorProfileByIdAndEmail: repository.findActiveDoctorProfileByIdAndEmail,
  findActiveDoctorStaffLink: repository.findActiveDoctorStaffLink,
  changeDoctorStaffLink: repository.changeDoctorStaffLink,
  insertStaffProfileWithSafety: repository.insertSafety,
  listStaffClinicalWorkRows: repository.clinicalWork,
  listStaffProfiles: repository.list,
  updateStaffProfileWithSafety: repository.updateSafety,
}));

import {
  changeStaff,
  createStaff,
  listStaffClinicalWork,
  parseStaffUpdateInput,
  parseStaffWriteInput,
  StaffDomainError,
} from "../../src/clinic/staff/staff.service";

const staffId = "11111111-1111-4111-8111-111111111111";
const actor = { clinicUserId: "clinic-user-a", clinicDatabase: {} } as never;
const timestamp = "2026-09-26T00:00:00.000Z";
const staffRow = {
  staff_id: staffId,
  full_name: "Dr. Asha Rai",
  staff_type: "doctor",
  job_title: "Dentist",
  phone: "+9779800000000",
  email: "asha@example.test",
  joined_on: "2026-09-01",
  base_salary_amount: 45000,
  status: "active",
  created_at: timestamp,
  updated_at: timestamp,
  row_version: 1,
};
const input = {
  fullName: "Dr. Asha Rai",
  staffType: "doctor",
  jobTitle: "Dentist",
  phone: "+9779800000000",
  email: "asha@example.test",
  joinedOn: "2026-09-01",
  baseSalaryAmount: 45000,
  status: "active",
};
const command = { idempotencyKey: "staff-test-command-001", requestId: "request-001" };
const env = {} as never;
const doctorProfileRow = {
  doctor_profile_id: "22222222-2222-4222-8222-222222222222",
  firebase_uid: "doctor-user-a",
  email_normalized: "asha@example.test",
  full_name: "Dr. Asha Rai",
  date_of_birth: null,
  experience_years: 10,
  status: "active",
  created_at: timestamp,
  updated_at: timestamp,
  row_version: 1,
};

describe("staff profile service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repository.findActiveDoctorProfileByEmail.mockResolvedValue(doctorProfileRow);
    repository.findActiveDoctorProfileByIdAndEmail.mockResolvedValue(true);
    repository.findActiveDoctorStaffLink.mockResolvedValue(null);
    repository.changeDoctorStaffLink.mockResolvedValue(undefined);
    repository.find.mockResolvedValue(staffRow);
  });

  it("accepts a complete staff profile with whole-NPR salary", () => {
    expect(parseStaffWriteInput(input)).toEqual(input);
  });

  it("rejects unsafe staff input before it reaches Clinic D1", () => {
    expect(() => parseStaffWriteInput({ ...input, staffType: "surgeon" })).toThrow(StaffDomainError);
    expect(() => parseStaffWriteInput({ ...input, baseSalaryAmount: 100.5 })).toThrow("whole non-negative NPR");
    expect(() => parseStaffWriteInput({ ...input, joinedOn: "2026-02-30" })).toThrow("joinedOn");
    expect(() => parseStaffUpdateInput(input)).toThrow("expectedRowVersion");
  });

  it("creates a staff profile attributed to the resolved clinic user", async () => {
    repository.receipt.mockResolvedValue(null);
    repository.insertSafety.mockResolvedValue(undefined);

    await expect(createStaff(actor, env, parseStaffWriteInput(input), command)).resolves.toMatchObject({
      staffId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      fullName: "Dr. Asha Rai",
      staffType: "doctor",
      rowVersion: 1,
    });
    expect(repository.insertSafety).toHaveBeenCalledWith(
      actor,
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      input,
      expect.objectContaining({
        commandScope: "clinic.staff.create",
        idempotencyKey: command.idempotencyKey,
        statusCode: 201,
      }),
    );
  });

  it("replays an identical create without issuing a second staff write", async () => {
    repository.receipt.mockResolvedValue({
      request_fingerprint: await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input))).then(
        (digest) => Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
      ),
      response_json: JSON.stringify({ staff: { staffId, fullName: input.fullName, staffType: input.staffType } }),
      status_code: 201,
    });

    await expect(createStaff(actor, env, parseStaffWriteInput(input), command)).resolves.toMatchObject({ staffId });
    expect(repository.insertSafety).not.toHaveBeenCalled();
  });

  it("returns a conflict instead of overwriting a concurrently changed staff profile", async () => {
    repository.receipt.mockResolvedValue(null);
    repository.find.mockResolvedValueOnce(staffRow).mockResolvedValueOnce({ ...staffRow, row_version: 2 });
    repository.updateSafety.mockResolvedValue(false);

    await expect(changeStaff(actor, env, staffId, { ...input, expectedRowVersion: 1 }, command)).rejects.toMatchObject({
      status: 409,
      code: "staff_conflict",
    });
  });

  it("reports completed stage activity for a doctor without turning it into pay", async () => {
    repository.find.mockResolvedValue(staffRow);
    repository.clinicalWork.mockResolvedValue([{ stageId: "stage-a", chargeAmount: 500 }]);

    await expect(listStaffClinicalWork(actor, staffId, { startDate: "2026-09-01", endDate: "2026-09-30" })).resolves.toEqual([{ stageId: "stage-a", chargeAmount: 500 }]);
    expect(repository.clinicalWork).toHaveBeenCalledWith(actor, staffId, { startDate: "2026-09-01", endDate: "2026-09-30" });
  });

  it("does not query clinical stages for non-doctor staff", async () => {
    repository.find.mockResolvedValue({ ...staffRow, staff_type: "receptionist" });
    await expect(listStaffClinicalWork(actor, staffId, null)).resolves.toEqual([]);
    expect(repository.clinicalWork).not.toHaveBeenCalled();
  });
});
