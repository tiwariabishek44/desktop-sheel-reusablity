import { Field, Select } from "@/shared/ui/workspace-primitives";
import type { ActiveMoneyAccount } from "./types";

export function MoneyAccountField({
  accounts,
  value,
  onChange,
  disabled = false,
  label = "Money account",
  required = true,
}: {
  accounts: ActiveMoneyAccount[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  required?: boolean;
}) {
  return (
    <Field label={label} required={required}>
      <Select aria-label={label} required={required} value={value} disabled={disabled || accounts.length === 0} onChange={(event) => onChange(event.target.value)}>
        <option value="">{accounts.length ? "Choose an account" : "No active accounts — add one in Money Accounts"}</option>
        {accounts.map((account) => (
          <option key={account.moneyAccountId} value={account.moneyAccountId}>
            {account.name} · {account.accountType}
          </option>
        ))}
      </Select>
    </Field>
  );
}
