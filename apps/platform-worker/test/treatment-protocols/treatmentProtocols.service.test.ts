import { describe, expect, it } from "vitest";
import { parseProtocolInput, TreatmentProtocolError } from "../../src/clinic/treatment-protocols/treatmentProtocols.service";

const validProtocol = () => ({
  name: "Root Canal + Crown",
  category: "Endodontics",
  description: "Two stage root canal workflow.",
  toothScope: "tooth",
  recordsCanalMeasurements: true,
  usesMobilityGrade: false,
  active: true,
  stages: [
    { stageOrder: 1, stageName: "Cleaning and shaping", price: 4500, active: true },
    { stageOrder: 2, stageName: "Crown", price: 8500, active: true },
  ],
});

describe("treatment protocol validation", () => {
  it("accepts a reusable protocol with whole-NPR stage prices", () => {
    expect(parseProtocolInput(validProtocol())).toEqual(validProtocol());
  });

  it("rejects duplicate stage orders and fractional stage prices", () => {
    const duplicateOrder = validProtocol();
    duplicateOrder.stages[1].stageOrder = 1;
    expect(() => parseProtocolInput(duplicateOrder)).toThrow(TreatmentProtocolError);

    const fractionalPrice = validProtocol();
    fractionalPrice.stages[0].price = 4500.5;
    expect(() => parseProtocolInput(fractionalPrice)).toThrow(TreatmentProtocolError);
  });

  it("does not allow an active protocol with no active stage", () => {
    const protocol = validProtocol();
    protocol.stages.forEach((stage) => { stage.active = false; });
    expect(() => parseProtocolInput(protocol)).toThrow("at least one active stage");
  });

  it("accepts a name-only inactive draft until its first stage is configured", () => {
    const protocol = { ...validProtocol(), active: false, stages: [] };
    expect(parseProtocolInput(protocol)).toEqual(protocol);
  });

  it("requires a current row version when updating a template", () => {
    expect(() => parseProtocolInput(validProtocol(), true)).toThrow("Refresh the protocol");
    expect(parseProtocolInput({ ...validProtocol(), rowVersion: 9 }, true).rowVersion).toBe(9);
  });
});
