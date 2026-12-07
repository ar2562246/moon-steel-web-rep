"use client";

import { Minus, Plus } from "lucide-react";

/** Default height matches the site Button (44px); `compact` matches small buttons (36px) for list rows. */
export function QuantityStepper({ value, onChange, label, compact = false }: { value: number; onChange: (n: number) => void; label: string; compact?: boolean }) {
  const set = (n: number) => onChange(Math.min(1000, Math.max(1, Math.floor(n) || 1)));
  return (
    <div className={`layer-1 inline-flex items-center rounded-lg ${compact ? "h-9" : "h-11"}`} role="group" aria-label={label}>
      <button type="button" className="flex h-full w-9 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40" onClick={() => set(value - 1)} disabled={value <= 1} aria-label="Fewer">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        className="h-full w-10 bg-transparent text-center text-sm outline-none"
        inputMode="numeric"
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        aria-label={`${label} quantity`}
      />
      <button type="button" className="flex h-full w-9 items-center justify-center text-muted-foreground hover:text-foreground" onClick={() => set(value + 1)} aria-label="More">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
