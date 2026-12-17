"use client";

// A command id identifies one user intent across a lost response or a second
// click. It is deliberately generated in the browser, but the repository
// transaction is the authority that accepts/rejects its replay.
const COMMAND_ID = /^[A-Za-z0-9_-]{8,150}$/;

function stableSerialize(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`)
    .join(",")}}`;
}

/** In-memory retry maps use the exact canonical shape, never JSON key order. */
export function idempotencySignature(value: unknown): string {
  return stableSerialize(value);
}

/** A stored fingerprint detects accidental reuse of one command for changed data. */
export async function idempotencyFingerprint(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(stableSerialize(value));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function newIdempotencyCommandId(prefix: string): string {
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 48) || "command";
  return `${safePrefix}_${crypto.randomUUID().replace(/-/g, "")}`;
}

export function assertIdempotencyCommandId(commandId: string): void {
  if (!COMMAND_ID.test(commandId)) {
    throw new Error("The save command identifier is invalid. Refresh the form and try again.");
  }
}
