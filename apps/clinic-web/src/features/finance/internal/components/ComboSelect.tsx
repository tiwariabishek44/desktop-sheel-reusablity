"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

// A dropdown you are never trapped in. It leads with a list of the clinic's usual choices, but a
// "+ Custom" toggle swaps the <select> for a free-text box — so a payment method, an expense
// category, a procedure the clinic does that nobody put in Settings can always be typed. Same
// pattern as the follow-up ReasonPicker, generalised so every vocabulary dropdown can share it.
//
// Use it ONLY for editable vocabulary (categories, methods, reasons). NOT for fixed enums (sex,
// done/pending) or entity references (a doctor, a chair, a lab) — free-typing those breaks the
// data they point at.

interface ComboSelectProps {
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string; // the select's empty option
  customPlaceholder?: string; // the text box's placeholder
  style?: React.CSSProperties; // the field's own look, so it matches its neighbours
}

export default function ComboSelect({
  options,
  value,
  onChange,
  placeholder = "Select…",
  customPlaceholder = "Type your own",
  style,
}: ComboSelectProps) {
  // Open in text mode when the stored value is something the list does not contain — an earlier
  // custom entry must come back as text, not silently reset to "Select…".
  const isCustomValue = value !== "" && !options.includes(value);
  const [custom, setCustom] = useState(isCustomValue);
  const typing = custom || isCustomValue;

  const base: React.CSSProperties = {
    width: "100%",
    padding: "9px 11px",
    border: "1px solid #a9b2c2",
    borderRadius: "8px",
    fontSize: "var(--fs-14)",
    color: "#1e293b",
    background: "#fff",
    fontFamily: "inherit",
    ...style,
  };

  if (typing) {
    return (
      <div style={{ position: "relative" }}>
        <input
          autoFocus={custom}
          className="control"
          style={{ ...base, paddingRight: "34px" }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={customPlaceholder}
        />
        <button
          type="button"
          onClick={() => {
            setCustom(false);
            onChange("");
          }}
          title="Pick from the list instead"
          style={{
            position: "absolute",
            right: "6px",
            top: "50%",
            transform: "translateY(-50%)",
            display: "grid",
            placeItems: "center",
            width: "22px",
            height: "22px",
            background: "transparent",
            border: "none",
            borderRadius: "6px",
            color: "#334155",
            cursor: "pointer",
          }}
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  return (
    <select
      className="control"
      style={{ ...base, cursor: "pointer" }}
      value={value}
      onFocus={(e) => {
        const picker = (e.currentTarget as HTMLSelectElement & { showPicker?: () => void }).showPicker;
        if (typeof picker === "function") {
          try {
            picker.call(e.currentTarget);
          } catch {
            // ignore browser gesture policy restrictions
          }
        }
      }}
      onChange={(e) => {
        if (e.target.value === "__custom__") {
          setCustom(true);
          onChange("");
        } else {
          onChange(e.target.value);
        }
      }}
    >
      <option value="">{placeholder}</option>
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
      <option value="__custom__">
        + Custom / Other…
      </option>
    </select>
  );
}
