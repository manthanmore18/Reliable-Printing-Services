"use client";
import { useState } from "react";

// A number box with − and + buttons. Starts at 1 unless told otherwise.
export default function Stepper({ value, onChange, defaultValue = 1, min = 1, max, name }:
  { value?: number; onChange?: (n: number) => void; defaultValue?: number; min?: number; max: number; name?: string }) {
  const [own, setOwn] = useState(defaultValue);
  const n = value ?? own;
  const set = (v: number) => { setOwn(v); onChange?.(v); };
  const btn = "h-10 w-10 rounded-lg border border-violet-700 text-xl text-violet-700";
  return (
    <span className="mt-1 flex items-center gap-2">
      <button type="button" aria-label="Decrease" className={btn} onClick={() => set(Math.max(min, n - 1))}>−</button>
      <input type="number" name={name} min={min} max={max} required value={Number.isNaN(n) ? "" : n}
        onChange={e => set(e.target.valueAsNumber)} className="h-10 w-20 rounded-lg border border-slate-300 text-center" />
      <button type="button" aria-label="Increase" className={btn} onClick={() => set(Math.min(max, (n || 0) + 1))}>+</button>
    </span>
  );
}
