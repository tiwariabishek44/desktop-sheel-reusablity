import { describe, expect, it } from "vitest";
import { capabilitiesForRole, hasClinicCapability, requireClinicCapability } from "../../src/clinic/auth/clinicAccess";

describe("clinic role capabilities", () => {
  it("gives administrators the complete clinic capability set", () => {
    const capabilities = capabilitiesForRole("admin");
    expect(capabilities).toContain("finance.manage");
    expect(capabilities).toContain("staff.manage");
    expect(capabilities).toContain("treatment_protocols.manage");
    expect(capabilities).toContain("clinic_users.manage");
    expect(capabilities).toContain("patient_payments.collect");
    expect(capabilities).toContain("patient_billing_ledger.read");
  });

  it("allows doctors to perform clinical work but not financial or account administration", () => {
    const actor = { role: "doctor" } as const;
    expect(hasClinicCapability(actor, "work_entry.access")).toBe(true);
    expect(hasClinicCapability(actor, "patient_record.access")).toBe(true);
    expect(hasClinicCapability(actor, "staff.reference.read")).toBe(true);
    expect(hasClinicCapability(actor, "treatment_protocols.reference.read")).toBe(true);
    expect(hasClinicCapability(actor, "patient_payments.collect")).toBe(false);
    expect(hasClinicCapability(actor, "patient_billing_ledger.read")).toBe(false);
    expect(hasClinicCapability(actor, "lab_tracker.access")).toBe(false);
    expect(hasClinicCapability(actor, "finance.manage")).toBe(false);
    expect(hasClinicCapability(actor, "staff.manage")).toBe(false);
    expect(hasClinicCapability(actor, "treatment_protocols.manage")).toBe(false);
  });

  it("allows reception to correct patient billing while denying Work Entry and finance administration", () => {
    const actor = { role: "reception" } as const;
    expect(hasClinicCapability(actor, "patient_payments.outstanding.read")).toBe(true);
    expect(hasClinicCapability(actor, "patient_payments.collect")).toBe(true);
    expect(hasClinicCapability(actor, "patient_billing_ledger.read")).toBe(true);
    expect(hasClinicCapability(actor, "staff.reference.read")).toBe(true);
    expect(hasClinicCapability(actor, "treatment_protocols.reference.read")).toBe(false);
    expect(hasClinicCapability(actor, "patient_payments.received.read")).toBe(true);
    expect(hasClinicCapability(actor, "patient_payments.correct")).toBe(true);
    expect(hasClinicCapability(actor, "finance.manage")).toBe(false);
    expect(hasClinicCapability(actor, "work_entry.access")).toBe(false);
    expect(() => requireClinicCapability(actor, "work_entry.access")).toThrowError(expect.objectContaining({ status: 403, code: "clinic_access_denied" }));
  });

  it.each(["admin", "doctor", "reception"] as const)("keeps patient records and treatment progress available to %s", (role) => {
    const actor = { role };
    expect(hasClinicCapability(actor, "patient_record.access")).toBe(true);
    expect(hasClinicCapability(actor, "treatment_progress.access")).toBe(true);
  });

  it.each(["admin", "reception"] as const)("allows %s to manage lab tracker work", (role) => {
    expect(hasClinicCapability({ role }, "lab_tracker.access")).toBe(true);
  });
});
