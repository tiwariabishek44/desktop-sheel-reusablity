"use client";

import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { type Product, PRODUCT_CATEGORIES, PRODUCT_UNITS } from "@/features/finance/internal/lib/domain";
import {
  Modal,
  ModalBody,
  ModalError,
  FieldPair,
  Field,
  Input,
  Select,
  InlineCheck,
} from "@/shared/ui/workspace-primitives";

// Add or edit one product. Also opened inline from the purchase form, so a product that arrives on
// today's invoice is created without leaving the invoice being typed.

export default function ProductFormModal({
  product,
  presetName,
  onClose,
  onSave,
}: {
  product?: Product;
  /** Seeds the name when opened from the purchase form's "+ new item". */
  presetName?: string;
  onClose: () => void;
  onSave: (data: Omit<Product, "id">) => Promise<void>;
}) {
  const [name, setName] = useState(product?.name ?? presetName ?? "");
  const [unit, setUnit] = useState(product?.unit ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [note, setNote] = useState(product?.note ?? "");
  const [active, setActive] = useState(product?.active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Unit is required, not optional: "2 gloves" and "2 boxes of gloves" differ by a hundredfold, and
  // a purchase recorded without it can never be totalled or counted afterwards.
  const canSave = name.trim().length > 0 && unit.trim().length > 0 && category.trim().length > 0;

  const submit = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        unit,
        category,
        active,
        note: note.trim() || undefined,
      });
    } catch (err) {
      setError((err as Error).message || "Couldn't save the product.");
    } finally {
      setSaving(false);
    }
  };

  const focusAndShowPicker = (targetId: string) => {
    const el = document.getElementById(targetId) as (HTMLInputElement | HTMLSelectElement | null);
    if (el) {
      el.focus();
      if ("showPicker" in el && typeof (el as any).showPicker === "function") {
        try {
          (el as any).showPicker();
        } catch {
          // ignore if blocked by browser policy without gesture
        }
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>, nextFieldId?: string) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (nextFieldId) {
        focusAndShowPicker(nextFieldId);
      } else {
        submit();
      }
    }
  };

  const triggerPickerOnFocus = (e: React.FocusEvent<HTMLSelectElement>) => {
    if ("showPicker" in e.target && typeof (e.target as any).showPicker === "function") {
      try {
        (e.target as any).showPicker();
      } catch {
        // ignore
      }
    }
  };

  return (
    <Modal title={product ? "Edit product" : "New product"} onClose={onClose}>
      <ModalBody as="form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Name" htmlFor="product-name-input">
          <Input
            id="product-name-input"
            autoFocus
            placeholder="e.g. Composite kit"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <FieldPair>
          <Field label="Unit" htmlFor="product-unit-input">
            <Select
              id="product-unit-input"
              value={unit}
              onFocus={triggerPickerOnFocus}
              onChange={(e) => setUnit(e.target.value)}
            >
              <option value="">Select unit</option>
              {PRODUCT_UNITS.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </Select>
          </Field>
          <Field label="Category" htmlFor="product-category-input">
            <Select
              id="product-category-input"
              value={category}
              onFocus={triggerPickerOnFocus}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Select category</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </Field>
        </FieldPair>

        <Field label="Note (optional)" htmlFor="product-note-input">
          <Input
            id="product-note-input"
            placeholder="Brand, shade, size — anything worth remembering"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        {product && (
          <InlineCheck
            label="Active — offered when recording a purchase"
            checked={active}
            onChange={setActive}
          />
        )}

        {error && <ModalError>{error}</ModalError>}

        <button id="product-submit-btn" type="submit" disabled={!canSave || saving} className="btn btn-primary btn-block">
          {saving ? <><Loader2 size={14} className="spin-icon" /> Saving…</> : <><Plus size={14} /> {product ? "Save product" : "Add product"}</>}
        </button>
      </ModalBody>
    </Modal>
  );
}
