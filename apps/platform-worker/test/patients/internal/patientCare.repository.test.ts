import { describe, expect, it, vi } from "vitest";
import { countPatientDirectoryRows, patientRegistrationContextRow, searchPatientRows } from "../../../src/clinic/patients/internal/patientCare.repository";

describe("patient directory repository", () => {
  it("reads the patient prefix and counter without incrementing it", async () => {
    const first = vi.fn().mockResolvedValue({ patient_number_prefix: "NAMO", current_value: 1888 });
    const prepare = vi.fn(() => ({ first }));

    await expect(patientRegistrationContextRow({ clinicDatabase: { prepare } } as never)).resolves.toEqual({
      patient_number_prefix: "NAMO",
      current_value: 1888,
    });

    expect(prepare.mock.calls[0][0]).toContain("JOIN clinic_counters");
    expect(prepare.mock.calls[0][0]).not.toContain("UPDATE");
  });

  it("pages patient numbers from newest to oldest", async () => {
    const all = vi.fn().mockResolvedValue({ results: [] });
    const bind = vi.fn(() => ({ all }));
    const prepare = vi.fn(() => ({ bind }));

    await searchPatientRows({ clinicDatabase: { prepare } } as never, {
      query: "",
      cohort: "all",
      monthStart: null,
      monthEnd: null,
    }, "NAMO-1874", 16);

    const sql = prepare.mock.calls[0][0] as string;
    expect(sql).toContain("(? IS NULL OR patient_number < ?)");
    expect(sql).toContain("ORDER BY patient_number DESC");
    expect(bind).toHaveBeenCalledWith("", "%%", "%%", "%%", "NAMO-1874", "NAMO-1874", 16);
  });

  it("applies the selected month to the all-patients directory", async () => {
    const all = vi.fn().mockResolvedValue({ results: [] });
    const bind = vi.fn(() => ({ all }));
    const prepare = vi.fn(() => ({ bind }));

    await searchPatientRows({ clinicDatabase: { prepare } } as never, {
      query: "",
      cohort: "all",
      monthStart: "2026-04-14",
      monthEnd: "2026-05-14",
    }, null, 11);

    expect(prepare.mock.calls[0][0]).toContain("p.registered_on BETWEEN ? AND ?");
    expect(bind).toHaveBeenCalledWith("", "%%", "%%", "%%", "2026-04-14", "2026-05-14", null, null, 11);
  });

  it("counts all patients inside the selected month", async () => {
    const first = vi.fn().mockResolvedValue({ all_count: 7, new_count: 7, regular_count: 2 });
    const bind = vi.fn(() => ({ first }));
    const prepare = vi.fn(() => ({ bind }));

    await expect(countPatientDirectoryRows({ clinicDatabase: { prepare } } as never, {
      query: "",
      cohort: "all",
      monthStart: "2026-04-14",
      monthEnd: "2026-05-14",
    })).resolves.toEqual({ all: 7, new: 7, regular: 2 });

    expect(prepare.mock.calls[0][0]).toContain("SUM(CASE WHEN p.registered_on BETWEEN ? AND ? THEN 1 ELSE 0 END) AS all_count");
    expect(bind).toHaveBeenCalledWith(
      "2026-04-14", "2026-05-14",
      "2026-04-14", "2026-05-14",
      "2026-04-14", "2026-05-14", "2026-04-14", "2026-05-14",
      "", "%%", "%%", "%%",
    );
  });
});
