"use client";

import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { QuantityStepper } from "@/features/quote-bag/QuantityStepper";
import { useQuoteBag } from "@/features/quote-bag/QuoteBagProvider";
import type { QuoteBagItem } from "@/features/quote-bag/types";
import { specLines } from "@/features/quote-bag/spec";
import { useLengthUnit } from "@/features/quote-bag/useLengthUnit";

/** One product in the quote list, with its whole configuration (one line per part) in the visitor's unit. */
export function QuoteBagItemRow({ item, onNavigate }: { item: QuoteBagItem; compact?: boolean; onNavigate?: () => void }) {
  const { update, remove } = useQuoteBag();
  const [unit] = useLengthUnit();
  const lines = item.spec?.length ? specLines(item.spec, unit) : item.summary;
  return (
    <li className="flex gap-3 py-3">
      {item.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image} alt="" className="h-16 w-16 shrink-0 rounded-md border border-border object-cover" />
      ) : (
        <div className="h-16 w-16 shrink-0 rounded-md border border-border bg-muted" />
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold leading-snug text-foreground">{item.name}</p>
          <button type="button" className="text-muted-foreground hover:text-destructive" onClick={() => remove(item.id)} aria-label={`Remove ${item.name}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
        {lines.length ? (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {lines.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          <QuantityStepper value={item.quantity} onChange={(quantity) => update(item.id, { quantity })} label={item.name} compact />
          <Link href={`${item.path}?edit=${encodeURIComponent(item.id)}#quote`} onClick={onNavigate} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
            <Pencil className="h-3 w-3" /> Edit
          </Link>
        </div>
      </div>
    </li>
  );
}
