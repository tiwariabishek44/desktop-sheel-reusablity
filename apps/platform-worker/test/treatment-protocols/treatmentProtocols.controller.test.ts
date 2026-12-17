import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const protocols = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), parse: vi.fn() }));
const commands = vi.hoisted(() => ({ run: vi.fn(), audit: vi.fn() }));

vi.mock("../../src/clinic/auth/clinicAuth.service", () => ({
  ClinicAuthorizationError: class ClinicAuthorizationError extends Error {
    constructor(readonly status: 401 | 403 | 503, readonly code: string, message: string) { super(message); }
  },
  resolveClinicActor: clinicAuth.resolve,
}));
vi.mock("../../src/clinic/treatment-protocols/treatmentProtocols.service", () => ({
  TreatmentProtocolError: class TreatmentProtocolError extends Error {
    constructor(readonly status: 400 | 404 | 409 | 422, readonly code: string, message: string) { super(message); }
  },
  listTreatmentProtocols: protocols.list,
  getTreatmentProtocol: protocols.get,
  createTreatmentProtocol: protocols.create,
  updateTreatmentProtocol: protocols.update,
  parseProtocolInput: protocols.parse,
}));
vi.mock("../../src/shared/clinicCommands", () => ({
  ClinicCommandError: class ClinicCommandError extends Error {
    constructor(readonly status: 409 | 422, readonly code: string, message: string) { super(message); }
  },
  idempotencyKey: () => "test-command-key",
  idempotentClinicCommand: commands.run,
  recordClinicAudit: commands.audit,
}));

import { treatmentProtocolsRoute } from "../../src/clinic/treatment-protocols/treatmentProtocols.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const actor = { clinicUserId: "clinic-user-a", role: "admin", clinicDatabase: {} };
const protocol = { protocolId: "11111111-1111-4111-8111-111111111111", name: "Root canal", stages: [] };

describe("treatment protocol clinic routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clinicAuth.resolve.mockResolvedValue(actor);
    protocols.list.mockResolvedValue([protocol]);
    protocols.get.mockResolvedValue(protocol);
    protocols.create.mockResolvedValue(protocol);
    protocols.update.mockResolvedValue(protocol);
    protocols.parse.mockReturnValue({ name: "Root canal" });
    commands.run.mockImplementation(async (_actor: unknown, _scope: string, _key: string, _input: unknown, execute: () => Promise<unknown>) => execute());
    commands.audit.mockResolvedValue(undefined);
  });

  it("resolves the tenant actor before listing a clinic's own templates", async () => {
    const response = await treatmentProtocolsRoute(new Request("https://api.test/v1/treatment-protocols", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    expect(clinicAuth.resolve).toHaveBeenCalledOnce();
    expect(protocols.list).toHaveBeenCalledWith(actor);
    expect(await response.json()).toEqual({ treatmentProtocols: [protocol] });
  });

  it("allows doctor reference reads but denies reception access to protocol definitions", async () => {
    clinicAuth.resolve.mockResolvedValue({ ...actor, role: "doctor" });
    const doctorResponse = await treatmentProtocolsRoute(new Request("https://api.test/v1/treatment-protocols", { headers: { authorization: "Bearer valid" } }), env);
    expect(doctorResponse.status).toBe(200);

    clinicAuth.resolve.mockResolvedValue({ ...actor, role: "reception" });
    const receptionResponse = await treatmentProtocolsRoute(new Request("https://api.test/v1/treatment-protocols", { headers: { authorization: "Bearer valid" } }), env);
    expect(receptionResponse.status).toBe(403);
  });

  it("creates a reusable template only through the resolved clinic actor", async () => {
    const response = await treatmentProtocolsRoute(new Request("https://api.test/v1/treatment-protocols", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "test-command-key" }, body: JSON.stringify({ name: "Root canal" }) }), env);
    expect(response.status).toBe(201);
    expect(protocols.parse).toHaveBeenCalledWith({ name: "Root canal" });
    expect(protocols.create).toHaveBeenCalledWith(actor, { name: "Root canal" });
  });

  it("requires the current protocol version for a template update", async () => {
    const id = protocol.protocolId;
    const response = await treatmentProtocolsRoute(new Request(`https://api.test/v1/treatment-protocols/${id}`, { method: "PUT", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "test-command-key" }, body: JSON.stringify({ rowVersion: 2 }) }), env);
    expect(response.status).toBe(200);
    expect(protocols.parse).toHaveBeenCalledWith({ rowVersion: 2 }, true);
    expect(protocols.update).toHaveBeenCalledWith(actor, id, { name: "Root canal" });
  });
});
