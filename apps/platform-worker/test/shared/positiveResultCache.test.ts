import { describe, expect, it, vi } from "vitest";
import { PositiveResultCache } from "../../src/shared/positiveResultCache";

describe("PositiveResultCache", () => {
  it("reuses a successful result, coalesces concurrent callers, and expires it", async () => {
    let now = 1_000;
    const cache = new PositiveResultCache<string>(100, 16, () => now);
    const load = vi.fn(async () => "allowed");

    await expect(Promise.all([cache.get("user", load), cache.get("user", load)])).resolves.toEqual(["allowed", "allowed"]);
    expect(load).toHaveBeenCalledTimes(1);
    await expect(cache.get("user", load)).resolves.toBe("allowed");
    expect(load).toHaveBeenCalledTimes(1);

    now += 101;
    await expect(cache.get("user", load)).resolves.toBe("allowed");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not cache a denied or failed lookup", async () => {
    const cache = new PositiveResultCache<string>(100);
    const denied = vi.fn(async () => null);
    await expect(cache.get("user", denied)).resolves.toBeNull();
    await expect(cache.get("user", denied)).resolves.toBeNull();
    expect(denied).toHaveBeenCalledTimes(2);

    const failed = vi.fn(async () => { throw new Error("authority unavailable"); });
    await expect(cache.get("user", failed)).rejects.toThrow("authority unavailable");
    await expect(cache.get("user", failed)).rejects.toThrow("authority unavailable");
    expect(failed).toHaveBeenCalledTimes(2);
  });
});
