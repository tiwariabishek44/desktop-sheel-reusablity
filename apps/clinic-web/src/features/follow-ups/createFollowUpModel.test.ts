import { describe, expect, it } from "vitest";
import { followUpCreateInput, type CreateFollowUpDraft } from "./createFollowUpModel";

const completeDraft: CreateFollowUpDraft = {
  patientId: "11111111-1111-4111-8111-111111111111",
  requestedByStaffId: "22222222-2222-4222-8222-222222222222",
  dueOn: "2026-10-20",
  dueTime: "10:30",
  reason: "Review healing",
};

describe("main Follow-ups create form", () => {
  it("builds the existing follow-up API input for an explicitly selected patient and doctor", () => {
    expect(followUpCreateInput(completeDraft, "2026-10-12")).toEqual({
      patientId: completeDraft.patientId,
      chiefComplaintId: null,
      requestedByStaffId: completeDraft.requestedByStaffId,
      dueOn: "2026-10-20",
      dueTime: "10:30",
      reason: "Review healing",
    });
  });

  it("preserves the existing optional-time behavior and trims the reason", () => {
    expect(followUpCreateInput({ ...completeDraft, dueTime: "", reason: "  Recall  " }, "2026-10-12"))
      .toMatchObject({ dueTime: null, reason: "Recall" });
  });

  it.each([
    ["patient", { patientId: null }],
    ["doctor", { requestedByStaffId: "" }],
    ["date", { dueOn: "" }],
    ["past date", { dueOn: "2026-10-11" }],
    ["reason", { reason: "   " }],
  ])("rejects a draft without a valid %s", (_label, patch) => {
    expect(followUpCreateInput({ ...completeDraft, ...patch }, "2026-10-12")).toBeNull();
  });
});
