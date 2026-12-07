"use client";

import { LENGTH_UNITS, UNIT_LABEL } from "@/lib/quote/units";
import { useLengthUnit } from "@/features/quote-bag/useLengthUnit";
import { cn } from "@/lib/utils";

/** Units for sizes: shown and typed in the visitor's choice, sent to us in millimetres. */
export function UnitSwitcher({ className }: { className?: string }) {
  const [unit, setUnit] = useLengthUnit();
  return (
    <div role="radiogroup" aria-label="Units for sizes" className={cn("inline-flex rounded border border-border p-0.5 layer-1", className)}>
      {LENGTH_UNITS.map((u) => (
        <button
          key={u}
          type="button"
          role="radio"
          aria-checked={unit === u}
          onClick={() => setUnit(u)}
          className={cn(
            "min-h-7 rounded-sm px-2 text-xs font-medium transition-colors",
            unit === u ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {UNIT_LABEL[u]}
        </button>
      ))}
    </div>
  );
}
