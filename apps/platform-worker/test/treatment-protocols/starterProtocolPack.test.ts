import { describe, expect, it } from "vitest";
import starterPack from "../../protocol-starter-pack-v2.json";

describe("clinical starter protocol pack", () => {
  it("has the agreed v2 clinic templates with stable unique codes", () => {
    expect(starterPack.code).toBe("dentmitra-clinical-starter-v2");
    expect(starterPack.version).toBe("v2");
    expect(starterPack.protocols).toHaveLength(19);
    expect(new Set(starterPack.protocols.map((protocol) => protocol.code)).size).toBe(starterPack.protocols.length);
    expect(starterPack.protocols.every((protocol) => protocol.stages.length > 0)).toBe(true);
    expect(starterPack.protocols.reduce((count, protocol) => count + protocol.stages.length, 0)).toBe(81);
  });

  it("matches the approved protocol names, scopes, clinical flags, and stage workflows", () => {
    expect(starterPack.protocols.map((protocol) => ({
      code: protocol.code,
      name: protocol.name,
      toothScope: protocol.toothScope,
      recordsCanalMeasurements: protocol.recordsCanalMeasurements,
      usesMobilityGrade: protocol.usesMobilityGrade,
      stages: protocol.stages,
    }))).toEqual([
      { code: "root-canal-crown", name: "Root Canal + Crown", toothScope: "tooth", recordsCanalMeasurements: true, usesMobilityGrade: false, stages: ["Consultation", "IOPAR", "RCT cleaning and shaping", "RCT cleaning and shaping", "obturation", "post core", "tooth prep and impression", "crown fitting", "GP removal"] },
      { code: "surgical-wisdom-extraction", name: "Surgical Wisdom Extraction", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Consultation", "surgical extraction normal", "suture removal", "IOPAR X-ray", "surgical extraction difficult"] },
      { code: "orthodontics-braces", name: "Orthodontics (Braces)", toothScope: "arch", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Records + bracket bonding", "monthly adjustment", "monthly adjustment", "debond + retainer", "consultation"] },
      { code: "complete-denture", name: "Complete Denture", toothScope: "arch", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Primary impressions", "bite registration", "try-in", "denture fit", "1-week review", "consultation", "secondary impression"] },
      { code: "scaling-polish", name: "Scaling & Polish", toothScope: "full_mouth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Gross scaling", "deep scaling", "polishing", "consultation"] },
      { code: "composite-filling", name: "Composite Filling", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Composite restoration small", "composite restoration deep", "pulp capping with MTA", "anterior build-up", "GIC restoration", "SDF", "composite with base liner", "consultation", "IOPAR"] },
      { code: "crown-bridges", name: "Crown & Bridges", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Zirconia", "metal ceramic (PFM)", "metal", "recementation", "crown removal"] },
      { code: "pedo-dontics", name: "Pedo-dontics", toothScope: "tooth", recordsCanalMeasurements: true, usesMobilityGrade: false, stages: ["Pulpectomy opening", "cleaning/shaping", "obturation & filling", "consultation", "IOPAR", "baby-tooth crown"] },
      { code: "extraction", name: "Extraction", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: true, stages: ["Grade 3 mobile", "normal extraction", "root stumps", "baby tooth with LA", "baby tooth without LA", "difficult extraction"] },
      { code: "rpd", name: "RPD", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Impression", "consultation", "acrylic base plate + 1 tooth", "each tooth for acrylic", "flexible base plate + 1 tooth", "each tooth for flexible"] },
      { code: "others", name: "Others", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Diamond", "fluoride", "night guard", "retainer"] },
      { code: "diamond", name: "diamond", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Consultation", "diamond"] },
      { code: "simple-extraction", name: "Simple Extraction", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Simple extraction", "healing review"] },
      { code: "single-implant", name: "Single Implant", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Consultation & CBCT", "implant placement (surgical)", "osseointegration healing review", "abutment + crown"] },
      { code: "mobility", name: "Mobility", toothScope: "tooth", recordsCanalMeasurements: false, usesMobilityGrade: true, stages: ["Scaling and root planing", "splinting", "extraction"] },
      { code: "fluoride-gel", name: "Fluoride Gel", toothScope: "full_mouth", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Fluoride gel application"] },
      { code: "retainers", name: "Retainers", toothScope: "arch", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Retainer delivery"] },
      { code: "night-guard", name: "Night Guard", toothScope: "arch", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Night-guard delivery"] },
      { code: "sports-guard", name: "Sports Guard", toothScope: "arch", recordsCanalMeasurements: false, usesMobilityGrade: false, stages: ["Sports-guard delivery"] },
    ]);
  });
});
