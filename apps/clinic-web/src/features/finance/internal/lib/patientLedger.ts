import type { LedgerEntry } from "@/features/finance/internal/lib/domain";

export type LedgerLike = Pick<LedgerEntry, "id" | "type" | "amount" | "discount" | "balanceDirection" | "reversesEntryId">;

/** Signed effect on what the patient owes: positive raises due, negative lowers it. */
export function ledgerBalanceEffect(entry: Omit<LedgerLike, "id"> | LedgerLike): number {
  if (entry.type === "charge") return entry.amount;
  if (entry.type === "payment") return -(entry.amount + (entry.discount ?? 0));
  return entry.balanceDirection === "increase" ? entry.amount : -entry.amount;
}

/** Active financial facts after append-only reversal entries are applied. */
export function effectiveLedgerEntries<T extends LedgerLike>(entries: T[]): T[] {
  const reversedIds = new Set(
    entries
      .map((entry) => entry.reversesEntryId)
      .filter((id): id is string => Boolean(id)),
  );
  return entries.filter((entry) => !entry.reversesEntryId && !reversedIds.has(entry.id));
}

export function ledgerBalance(entries: LedgerLike[]): number {
  return effectiveLedgerEntries(entries).reduce((total, entry) => total + ledgerBalanceEffect(entry), 0);
}
