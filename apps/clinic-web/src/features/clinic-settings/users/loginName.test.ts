import { describe, expect, it } from "vitest";
import { cleanLoginNameInput, finalLoginName } from "./loginName";

describe("clinic login name", () => {
  it("keeps a trailing hyphen while the administrator is still typing", () => {
    expect(cleanLoginNameInput("abc-")).toBe("abc-");
    expect(cleanLoginNameInput("abc-doctor")).toBe("abc-doctor");
  });

  it("normalizes unsupported separators without blocking hyphenated names", () => {
    expect(cleanLoginNameInput("  ABC Doctor--One ")).toBe("abc-doctor-one-");
  });

  it("removes an unfinished trailing hyphen before submission", () => {
    expect(finalLoginName("abc-doctor-")).toBe("abc-doctor");
  });
});
