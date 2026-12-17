import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  activeLabSupplier: vi.fn(),
  assignLabOrder: vi.fn(),
  findLabOrderCommandReceipt: vi.fn(),
  findLabOrderRow: vi.fn(),
  insertLabOrder: vi.fn(),
  listLabOrderRows: vi.fn(),
  patientAndComplaintExist: vi.fn(),
  unassignLabOrder: vi.fn(),
  updateLabOrder: vi.fn(),
}));

vi.mock("../../src/clinic/labs/labOrders.repository", () => repository);

import { assignLabRequest, changeLabOrder, createLabOrder, LabOrderDomainError, parseLabOrderAssignmentInput, parseLabOrderCreateInput, parseLabOrderUpdateInput } from "../../src/clinic/labs/labOrders.service";

const patientId = "11111111-1111-4111-8111-111111111111";
const complaintId = "22222222-2222-4222-8222-222222222222";
const supplierId = "33333333-3333-4333-8333-333333333333";
const orderId = "44444444-4444-4444-8444-444444444444";
const actor = { clinicUserId: "clinic-user-a", clinicDatabase: {}, role: "reception" } as never;
const command = { idempotencyKey: "lab-order-command-001", requestId: "request-001" };
const input = {
  patientId, chiefComplaintId: complaintId, supplierId, labWorkName: "Zirconia crown",
  toothScope: "46", shade: "A2", requestedOn: "2026-09-27", sentOn: "2026-09-27", status: "sent" as const, note: null,
};

const row = {
  lab_order_id: orderId, patient_id: patientId, patient_number: "SD-0001", patient_name: "Sita Rai", chief_complaint_id: complaintId,
  supplier_id: supplierId, lab_name_snapshot: "Himal Dental Lab", lab_work_name: "Zirconia crown", tooth_scope: "46", shade: "A2",
  requested_on: "2026-09-27", sent_on: "2026-09-27", received_on: null, fitted_on: null, status: "sent" as const, clinical_note: null, reception_note: null,
  created_at: "2026-09-27T00:00:00.000Z", updated_at: "2026-09-27T00:00:00.000Z", created_by_clinic_user_id: "clinic-user-a",
  updated_by_clinic_user_id: "clinic-user-a", row_version: 1,
};

describe("lab order service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repository.findLabOrderCommandReceipt.mockResolvedValue(null);
    repository.patientAndComplaintExist.mockResolvedValue({ patient_number: "SD-0001", patient_name: "Sita Rai" });
    repository.activeLabSupplier.mockResolvedValue({ supplier_id: supplierId, name: "Himal Dental Lab" });
    repository.findLabOrderRow.mockResolvedValue(null);
    repository.insertLabOrder.mockResolvedValue(undefined);
  });

  it("validates a clinical lab order without accepting supplier pricing", () => {
    expect(parseLabOrderCreateInput(input)).toMatchObject(input);
    expect(() => parseLabOrderCreateInput({ ...input, status: "paid" })).toThrow(LabOrderDomainError);
    expect(() => parseLabOrderCreateInput({ ...input, receivedOn: undefined, status: "received" })).toThrow("receivedOn");
  });

  it("requires an optimistic version for edits", () => {
    expect(() => parseLabOrderUpdateInput({ status: "received" })).toThrow("expectedRowVersion");
    expect(parseLabOrderUpdateInput({ expectedRowVersion: 1, status: "received", receivedOn: "2026-09-28" })).toEqual({ expectedRowVersion: 1, status: "received", receivedOn: "2026-09-28" });
    expect(parseLabOrderUpdateInput({ expectedRowVersion: 1, status: "pending_assignment", clearAssignment: true })).toEqual({ expectedRowVersion: 1, status: "pending_assignment", clearAssignment: true });
    expect(() => parseLabOrderUpdateInput({ expectedRowVersion: 1, status: "pending_assignment" })).toThrow("clearAssignment");
  });

  it("requires reception to complete lab details before sending a pending request", async () => {
    expect(() => parseLabOrderAssignmentInput({ supplierId, sentOn: "2026-09-27", expectedRowVersion: 1 })).toThrow("labWorkName");
    const assignment = parseLabOrderAssignmentInput({ supplierId, labWorkName: "Zirconia crown", toothScope: "46", shade: "A2", sentOn: "2026-09-27", receptionNote: "Pickup arranged", expectedRowVersion: 1 });
    repository.findLabOrderRow
      .mockResolvedValueOnce({ ...row, supplier_id: null, lab_name_snapshot: null, lab_work_name: "", tooth_scope: null, shade: null, sent_on: null, status: "pending_assignment" })
      .mockResolvedValueOnce({ ...row, clinical_note: null, reception_note: "Pickup arranged", row_version: 2 });
    repository.assignLabOrder.mockResolvedValue(true);

    await expect(assignLabRequest(actor, orderId, assignment, command)).resolves.toMatchObject({
      labWorkName: "Zirconia crown", toothScope: "46", shade: "A2", status: "sent",
    });
    expect(repository.assignLabOrder).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ labWorkName: "Zirconia crown", toothScope: "46", shade: "A2", status: "sent" }),
      assignment,
      "Himal Dental Lab",
      expect.any(Object),
    );
  });

  it("rejects an order when the complaint or lab supplier is not eligible", async () => {
    repository.patientAndComplaintExist.mockResolvedValueOnce(false);
    await expect(createLabOrder(actor, input, command)).rejects.toMatchObject({ status: 404, code: "lab_order_not_found" });
    repository.patientAndComplaintExist.mockResolvedValue({ patient_number: "SD-0001", patient_name: "Sita Rai" });
    repository.activeLabSupplier.mockResolvedValueOnce(null);
    await expect(createLabOrder(actor, input, command)).rejects.toMatchObject({ status: 422, code: "invalid_lab_order_input" });
  });

  it("creates a retry-safe order and allows an editable status correction", async () => {
    await expect(createLabOrder(actor, input, command)).resolves.toMatchObject({ labOrderId: expect.stringMatching(/^[0-9a-f-]{36}$/), status: "sent" });
    expect(repository.insertLabOrder).toHaveBeenCalledWith(actor, expect.stringMatching(/^[0-9a-f-]{36}$/), input, "Himal Dental Lab", expect.objectContaining({ commandScope: "clinic.lab_order.create" }));

    repository.findLabOrderRow.mockResolvedValue({ ...row, status: "received", received_on: "2026-09-28", row_version: 2 });
    repository.updateLabOrder.mockResolvedValue(true);
    await expect(changeLabOrder(actor, orderId, { expectedRowVersion: 2, status: "sent" }, command)).resolves.toMatchObject({ labOrderId: orderId });
    expect(repository.updateLabOrder).toHaveBeenCalledWith(actor, expect.objectContaining({ labOrderId: orderId, status: "sent" }), expect.objectContaining({ expectedRowVersion: 2, status: "sent" }), expect.any(Object));
  });

  it("clears the supplier and dispatch dates when a sent order returns to pending", async () => {
    repository.findLabOrderRow
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce({ ...row, supplier_id: null, lab_name_snapshot: null, sent_on: null, status: "pending_assignment", row_version: 2 });
    repository.unassignLabOrder.mockResolvedValue(true);

    await expect(changeLabOrder(actor, orderId, { expectedRowVersion: 1, status: "pending_assignment", clearAssignment: true }, command)).resolves.toMatchObject({
      labOrderId: orderId, supplierId: null, labNameSnapshot: null, sentOn: null, status: "pending_assignment",
    });
    expect(repository.unassignLabOrder).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ supplierId: null, labNameSnapshot: null, sentOn: null, receivedOn: null, fittedOn: null, status: "pending_assignment" }),
      { expectedRowVersion: 1, status: "pending_assignment", clearAssignment: true },
      expect.objectContaining({ action: "lab_order_unassigned" }),
    );
  });

  it("does not let a fitted lab order move backwards", async () => {
    repository.findLabOrderRow.mockResolvedValue({ ...row, status: "fitted", received_on: "2026-09-28", fitted_on: "2026-09-29", row_version: 3 });

    await expect(changeLabOrder(actor, orderId, { expectedRowVersion: 3, status: "received" }, command)).rejects.toMatchObject({
      status: 409,
      code: "lab_order_conflict",
    });
    expect(repository.updateLabOrder).not.toHaveBeenCalled();
  });
});
