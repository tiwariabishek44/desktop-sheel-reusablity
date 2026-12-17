"use client";

import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import { type Supplier, todayISO } from "@/features/finance/internal/lib/domain";
import { readRupees, rupeeValue } from "@/shared/money/inputs";
import {
  Modal,
  ModalBody,
  ModalError,
  FieldPair,
  Field,
  Input,
  InlineCheck,
  Select,
} from "@/shared/ui/workspace-primitives";

// Add or edit one supplier. Also opened inline from the purchase form.

export default function SupplierFormModal({
  supplier,
  presetName,
  onClose,
  onSave,
}: {
  supplier?: Supplier;
  presetName?: string;
  onClose: () => void;
  onSave: (data: Omit<Supplier, "id">) => Promise<void>;
}) {
  const [name, setName] = useState(supplier?.name ?? presetName ?? "");
  const [contactPerson, setContactPerson] = useState(supplier?.contactPerson ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [address, setAddress] = useState(supplier?.address ?? "");
  const [openingBalance, setOpeningBalance] = useState(supplier?.openingBalance ?? 0);
  const [openingAsOf, setOpeningAsOf] = useState(supplier?.openingAsOf || todayISO());
  const [active, setActive] = useState(supplier?.active ?? true);
  const [supplierType, setSupplierType] = useState<"goods" | "lab" | "both">(
    supplier?.supplierType ?? (supplier?.isLab ? "lab" : "goods"),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Only the name is required — a supplier known by name alone is still worth recording, and
  // demanding an email for the shop down the road just means somebody types a fake one.
  const canSave = name.trim().length > 0;

  const submit = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        active,
        openingBalance,
        openingAsOf,
        supplierType,
        isLab: supplierType === "lab" || supplierType === "both",
      });
    } catch (err) {
      setError((err as Error).message || "Couldn't save the supplier.");
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, nextFieldId?: string) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (nextFieldId) {
        const nextEl = document.getElementById(nextFieldId);
        if (nextEl) nextEl.focus();
      } else {
        submit();
      }
    }
  };

  return (
    <Modal title={supplier ? "Edit supplier" : "New supplier"} onClose={onClose} maxWidth={520}>
      <ModalBody as="form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Supplier name" htmlFor="supplier-name-input">
          <Input
            id="supplier-name-input"
            autoFocus
            placeholder="e.g. Dental Depot"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <FieldPair>
          <Field label="Contact person" htmlFor="supplier-contact-input">
            <Input
              id="supplier-contact-input"
              placeholder="Optional"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
            />
          </Field>
          <Field label="Phone" htmlFor="supplier-phone-input">
            <Input
              id="supplier-phone-input"
              inputMode="tel"
              placeholder="Optional"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
        </FieldPair>

        <Field label="Email" htmlFor="supplier-email-input">
          <Input
            id="supplier-email-input"
            inputMode="email"
            placeholder="Optional"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Field label="Address" htmlFor="supplier-address-input">
          <Input
            id="supplier-address-input"
            placeholder="Optional"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>

        <Field label="Supplier type" htmlFor="supplier-type-input">
          <Select
            id="supplier-type-input"
            value={supplierType}
            onChange={(e) => setSupplierType(e.target.value as "goods" | "lab" | "both")}
          >
            <option value="goods">Goods supplier</option>
            <option value="lab">Dental lab</option>
            <option value="both">Goods supplier and dental lab</option>
          </Select>
        </Field>

        {/* The number that removes the need for a migration script. Instead of a script guessing
            whether a pre-cutover invoice was ever settled, the clinic states what it owes TODAY —
            the one figure it actually knows. Everything before this date is settled by definition. */}
        <FieldPair>
          <Field
            label="Opening balance"
            htmlFor="supplier-opening-input"
            hint="Already owed when you started tracking here. Leave 0 if nothing."
          >
            <Input
              id="supplier-opening-input"
              inputMode="decimal"
              placeholder="0"
              value={rupeeValue(openingBalance)}
              onChange={(e) => setOpeningBalance(readRupees(e.currentTarget))}
            />
          </Field>
          <Field label="As of" htmlFor="supplier-opening-asof" hint="The date that balance was true.">
            <DatePicker
              value={openingAsOf}
              max={todayISO()}
              onChange={setOpeningAsOf}
              fluid
            />
          </Field>
        </FieldPair>

        {supplier && (
          <InlineCheck
            label="Active — offered when recording a purchase"
            checked={active}
            onChange={setActive}
          />
        )}

        {error && <ModalError>{error}</ModalError>}

        <button id="supplier-submit-btn" type="submit" disabled={!canSave || saving} className="btn btn-primary btn-block">
          {saving ? <><Loader2 size={14} className="spin-icon" /> Saving…</> : <><Plus size={14} /> {supplier ? "Save supplier" : "Add supplier"}</>}
        </button>
      </ModalBody>
    </Modal>
  );
}
