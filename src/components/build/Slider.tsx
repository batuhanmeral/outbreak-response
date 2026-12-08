"use client";

import { useId, type ReactNode } from "react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  text: string;
  hint?: ReactNode;
  onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, step, text, hint, onChange }: Props) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id}>{label}</label>
        <span className="font-bold tabular-nums">{text}</span>
      </div>
      <input
        id={id}
        type="range"
        className="mt-1 block w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
