import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolveDoctorClinicContext: vi.fn(),
  readDoctorCaseCounts: vi.fn(),
  readDoctorCaseHeader: vi.fn(),
  readDoctorCaseRows: vi.fn(),
  readDoctorCaseTreatmentRows: vi.fn(),
  readDoctorPatientCases: vi.fn(),
  readDoctorPatientFollowUpRows: vi.fn(),
  readDoctorPatientHeader: vi.fn(),
  readDoctorPatientNotes: vi.fn(),
  readDoctorPatientPeriodontalRows: vi.fn(),
  readDoctorPatientPrescriptionRows: vi.fn(),
  readDoctorPatientRows: vi.fn(),
  readDoctorPatientTreatmentRows: vi.fn(),
  readDoctorSalaryPayouts: vi.fn(),
}));

vi.mock("../../src/doctor/doctorClinicAccess.service", () => ({
  DoctorClinicAccessError: class DoctorClinicAccessError extends Error {},
  resolveDoctorClinicContext: mocks.resolveDoctorClinicContext,
}));

vi.mock("../../src/doctor/doctorMobile.repository", () => ({
  readDoctorCaseCounts: mocks.readDoctorCaseCounts,
  readDoctorCaseHeader: mocks.readDoctorCaseHeader,
  readDoctorCaseRows: mocks.readDoctorCaseRows,
  readDoctorCaseTreatmentRows: mocks.readDoctorCaseTreatmentRows,
  readDoctorPatientCases: mocks.readDoctorPatientCases,
  readDoctorPatientFollowUpRows: mocks.readDoctorPatientFollowUpRows,
  readDoctorPatientHeader: mocks.readDoctorPatientHeader,
  readDoctorPatientNotes: mocks.readDoctorPatientNotes,
  readDoctorPatientPeriodontalRows: mocks.readDoctorPatientPeriodontalRows,
  readDoctorPatientPrescriptionRows: mocks.readDoctorPatientPrescriptionRows,
  readDoctorPatientRows: mocks.readDoctorPatientRows,
  readDoctorPatientTreatmentRows: mocks.readDoctorPatientTreatmentRows,
  readDoctorSalaryPayouts: mocks.readDoctorSalaryPayouts,
}));

import {
  DoctorMobileError,
  readDoctorCase,
  readDoctorCases,
  readDoctorEarnings,
  readDoctorPatient,
  readDoctorPatients,
} from "../../src/doctor/doctorMobile.service";

const context = {
  linkId: "11111111-1111-4111-8111-111111111111",
  clinicName: "Test Clinic",
  staffId: "22222222-2222-4222-8222-222222222222",
  staffName: "Dr Test",
  timezone: "Asia/Kathmandu",
  clinicDatabase: { prepare: vi.fn() },
};

describe("doctor mobile read service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveDoctorClinicContext.mockResolvedValue(context);
    mocks.readDoctorCaseCounts.mockResolvedValue({ all: 0, inProgress: 0, completed: 0 });
    mocks.readDoctorCaseRows.mockResolvedValue([]);
    mocks.readDoctorPatientRows.mockResolvedValue([]);
    mocks.readDoctorSalaryPayouts.mockResolvedValue({ totalAmount: 0, count: 0, payouts: [] });
  });

  it("uses the resolved linked staff ID for case lists and ignores caller-selected staff fields", async () => {
    const result = await readDoctorCases({} as never, "firebase-uid", {
      linkId: context.linkId,
      cursor: null,
      limit: null,
    });

    expect(mocks.resolveDoctorClinicContext).toHaveBeenCalledWith({}, "firebase-uid", context.linkId);
    expect(mocks.readDoctorCaseRows).toHaveBeenCalledWith(context.clinicDatabase, context.staffId, 21, 0);
    expect(result).toMatchObject({ clinic: { linkId: context.linkId }, cases: [], nextCursor: null });
    expect(result.clinic).not.toHaveProperty("staffId");
  });

  it("returns the opaque offset cursor only when another page exists", async () => {
    mocks.readDoctorCaseRows.mockResolvedValue(Array.from({ length: 21 }, (_, index) => ({
      chief_complaint_id: `case-${index}`,
      patient_id: "patient",
      patient_number: "PT-1",
      patient_name: "Patient",
      chief_complaint: "Complaint",
      opened_on: "2026-01-01",
      case_status: "open",
      outcome_note: null,
      protocol_count: 0,
      completed_stage_count: 0,
      total_stage_count: 0,
    })));

    const result = await readDoctorCases({} as never, "firebase-uid", {
      linkId: context.linkId,
      cursor: "40",
      limit: "20",
    });

    expect(result.cases).toHaveLength(20);
    expect(result.nextCursor).toBe("60");
    expect(mocks.readDoctorCaseRows).toHaveBeenCalledWith(context.clinicDatabase, context.staffId, 21, 40);
  });

  it("hides guessed case IDs when the assigned-doctor relationship does not match", async () => {
    mocks.readDoctorCaseHeader.mockResolvedValue(null);

    await expect(readDoctorCase({} as never, "firebase-uid", context.linkId, "33333333-3333-4333-8333-333333333333"))
      .rejects.toMatchObject({ status: 404, code: "doctor_mobile_not_found" });

    expect(mocks.readDoctorCaseHeader).toHaveBeenCalledWith(
      context.clinicDatabase,
      context.staffId,
      "33333333-3333-4333-8333-333333333333",
    );
    expect(mocks.readDoctorCaseTreatmentRows).not.toHaveBeenCalled();
  });

  it("hides guessed patient IDs before reading any clinical section", async () => {
    mocks.readDoctorPatientHeader.mockResolvedValue(null);

    await expect(readDoctorPatient({} as never, "firebase-uid", context.linkId, "33333333-3333-4333-8333-333333333333"))
      .rejects.toMatchObject({ status: 404, code: "doctor_mobile_not_found" });

    expect(mocks.readDoctorPatientHeader).toHaveBeenCalledWith(
      context.clinicDatabase,
      context.staffId,
      "33333333-3333-4333-8333-333333333333",
    );
    expect(mocks.readDoctorPatientCases).not.toHaveBeenCalled();
    expect(mocks.readDoctorPatientPeriodontalRows).not.toHaveBeenCalled();
    expect(mocks.readDoctorPatientPrescriptionRows).not.toHaveBeenCalled();
  });

  it("returns supported patient sections only after staff-scoped access succeeds", async () => {
    mocks.readDoctorPatientHeader.mockResolvedValue({
      patient_id: "33333333-3333-4333-8333-333333333333",
      patient_number: "PT-1",
      full_name: "Patient",
      date_of_birth: null,
      sex: null,
      phone: null,
      address: null,
      registered_on: "2026-01-01",
      status: "active",
      conditions_summary: null,
      current_medications_summary: null,
      habits_summary: null,
      medical_notes: null,
    });
    mocks.readDoctorPatientCases.mockResolvedValue([]);
    mocks.readDoctorPatientNotes.mockResolvedValue([]);
    mocks.readDoctorPatientTreatmentRows.mockResolvedValue([]);
    mocks.readDoctorPatientPeriodontalRows.mockResolvedValue([]);
    mocks.readDoctorPatientPrescriptionRows.mockResolvedValue([]);
    mocks.readDoctorPatientFollowUpRows.mockResolvedValue([]);

    const result = await readDoctorPatient({} as never, "firebase-uid", context.linkId, "33333333-3333-4333-8333-333333333333");

    expect(mocks.readDoctorPatientCases).toHaveBeenCalledWith(context.clinicDatabase, context.staffId, "33333333-3333-4333-8333-333333333333");
    expect(mocks.readDoctorPatientNotes).toHaveBeenCalledWith(context.clinicDatabase, context.staffId, "33333333-3333-4333-8333-333333333333");
    expect(mocks.readDoctorPatientPeriodontalRows).toHaveBeenCalledWith(context.clinicDatabase, context.staffId, "33333333-3333-4333-8333-333333333333");
    expect(mocks.readDoctorPatientFollowUpRows).toHaveBeenCalledWith(context.clinicDatabase, context.staffId, "33333333-3333-4333-8333-333333333333");
    expect(result.patient.unavailableSections).toEqual(["imaging", "billing"]);
    expect(result.patient).not.toHaveProperty("billing");
  });

  it("uses only the server-resolved staff ID for recorded salary payouts", async () => {
    mocks.readDoctorSalaryPayouts.mockResolvedValue({ totalAmount: 92000, count: 1, payouts: [{
      salary_payout_id: "payout",
      pay_period: "2026-10",
      payout_type: "salary",
      amount: 92000,
      paid_on: "2026-10-31",
      payment_method: "bank_transfer",
      note: null,
      status: "recorded",
    }] });

    const result = await readDoctorEarnings({} as never, "firebase-uid", {
      linkId: context.linkId,
      payPeriod: "2026-10",
    });

    expect(mocks.readDoctorSalaryPayouts).toHaveBeenCalledWith(context.clinicDatabase, context.staffId, "2026-10");
    expect(result.earnings).toMatchObject({ basis: "salary_payouts", totalAmount: 92000, payoutCount: 1 });
    expect(result.earnings.payouts[0]).not.toHaveProperty("staffId");
  });

  it("rejects invalid paging and payroll periods", async () => {
    await expect(readDoctorPatients({} as never, "firebase-uid", {
      linkId: context.linkId,
      cursor: "-1",
      limit: null,
    })).rejects.toBeInstanceOf(DoctorMobileError);

    await expect(readDoctorEarnings({} as never, "firebase-uid", {
      linkId: context.linkId,
      payPeriod: "2026-13",
    })).rejects.toMatchObject({ status: 400, code: "doctor_mobile_invalid" });
    expect(mocks.resolveDoctorClinicContext).not.toHaveBeenCalled();
  });
});
