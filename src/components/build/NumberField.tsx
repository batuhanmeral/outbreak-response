"use client";

import { useState } from "react";

interface Props {
  id: string;
  value: number;
  min: number;
  max: number;
  className?: string;
  onChange: (value: number) => void;
}

/** Keeps what is being typed, and passes on only numbers that are allowed. */
export function NumberField({ id, value, min, max, className = "", onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      className={`field ${className}`}
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        const n = e.target.valueAsNumber;
        setDraft(e.target.value);
        if (Number.isFinite(n) && n === clamp(n)) onChange(n);
      }}
      onBlur={() => {
        const n = draft === null || draft.trim() === "" ? NaN : Number(draft);
        if (Number.isFinite(n)) onChange(clamp(n));
        setDraft(null);
      }}
    />
  );
}
