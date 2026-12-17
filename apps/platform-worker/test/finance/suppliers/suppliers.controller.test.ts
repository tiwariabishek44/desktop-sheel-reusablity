import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const suppliers = vi.hoisted(() => ({ list: vi.fn(), listLab: vi.fn(), create: vi.fn(), update: vi.fn(), parseWrite: vi.fn(), parseUpdate: vi.fn(), readType: vi.fn() }));

vi.mock("../../../src/clinic/auth/clinicAuth.service", () => ({
  ClinicAuthorizationError: class ClinicAuthorizationError extends Error { constructor(readonly status: 401 | 403 | 503, readonly code: string, message: string) { super(message); } },
  resolveClinicActor: clinicAuth.resolve,
}));
vi.mock("../../../src/clinic/finance/suppliers/suppliers.service", () => ({
  SupplierDomainError: class SupplierDomainError extends Error { constructor(readonly status: 404 | 409 | 422, readonly code: string, message: string) { super(message); } },
  listSuppliers: suppliers.list, listLabSuppliers: suppliers.listLab, createSupplier: suppliers.create, changeSupplier: suppliers.update, readSupplierType: suppliers.readType,
  parseSupplierWriteInput: suppliers.parseWrite, parseSupplierUpdateInput: suppliers.parseUpdate,
}));

import { getSupplierList, patchSupplier, postSupplier } from "../../../src/clinic/finance/suppliers/suppliers.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const actor = { clinicUserId: "clinic-user-a", role: "admin", clinicDatabase: {} };
const supplier = { supplierId: "11111111-1111-4111-8111-111111111111", name: "Dental Depot", supplierType: "goods", active: true };
const input = { name: "Dental Depot", supplierType: "goods", active: true };

describe("supplier clinic routes", () => {
  beforeEach(() => {
    vi.clearAllMocks(); clinicAuth.resolve.mockResolvedValue(actor); suppliers.list.mockResolvedValue([supplier]);
    suppliers.listLab.mockResolvedValue([{ ...supplier, supplierType: "lab" }]); suppliers.readType.mockResolvedValue("lab");
    suppliers.create.mockResolvedValue(supplier); suppliers.update.mockResolvedValue(supplier); suppliers.parseWrite.mockReturnValue(input); suppliers.parseUpdate.mockReturnValue({ ...input, expectedRowVersion: 1 });
  });

  it("keeps general suppliers in Finance while allowing the shared Lab Tracker supplier scope", async () => {
    const reception = { ...actor, role: "reception" };
    clinicAuth.resolve.mockResolvedValue(reception);
    const denied = await getSupplierList(new Request("https://api.test/v1/clinic/suppliers", { headers: { authorization: "Bearer valid" } }), env);
    expect(denied.status).toBe(403);
    const allowed = await getSupplierList(new Request("https://api.test/v1/clinic/suppliers?scope=lab", { headers: { authorization: "Bearer valid" } }), env);
    expect(allowed.status).toBe(200);
    expect(suppliers.listLab).toHaveBeenCalledWith(reception);
  });

  it("resolves the authorised tenant before listing suppliers", async () => {
    const response = await getSupplierList(new Request("https://api.test/v1/clinic/suppliers", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200); expect(clinicAuth.resolve).toHaveBeenCalledOnce(); expect(suppliers.list).toHaveBeenCalledWith(actor); expect(await response.json()).toEqual({ suppliers: [supplier] });
  });

  it("creates a supplier through the resolved tenant actor and idempotency key", async () => {
    const response = await postSupplier(new Request("https://api.test/v1/clinic/suppliers", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "supplier-command-key" }, body: JSON.stringify(input) }), env);
    expect(response.status).toBe(201); expect(suppliers.parseWrite).toHaveBeenCalledWith(input); expect(suppliers.create).toHaveBeenCalledWith(actor, input, expect.objectContaining({ idempotencyKey: "supplier-command-key" }));
  });

  it("requires the expected version for an update", async () => {
    const response = await patchSupplier(new Request(`https://api.test/v1/clinic/suppliers/${supplier.supplierId}`, { method: "PATCH", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "supplier-command-key" }, body: JSON.stringify({ ...input, expectedRowVersion: 1 }) }), env, supplier.supplierId);
    expect(response.status).toBe(200); expect(suppliers.parseUpdate).toHaveBeenCalledWith({ ...input, expectedRowVersion: 1 }); expect(suppliers.update).toHaveBeenCalledWith(actor, supplier.supplierId, { ...input, expectedRowVersion: 1 }, expect.objectContaining({ idempotencyKey: "supplier-command-key" }));
  });
});
