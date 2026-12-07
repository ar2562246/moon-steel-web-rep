"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { trackGenerateLead } from "@/lib/analytics/gtag";
import { getCatalogProductCover } from "@/features/catalog/paths";
import type { CatalogProduct } from "@/features/catalog/types";
import { QuantityStepper } from "@/features/quote-bag/QuantityStepper";
import { useQuoteBag } from "@/features/quote-bag/QuoteBagProvider";
import type { QuoteBagItem } from "@/features/quote-bag/types";

type Option = { value: string; label: string };
type Field = { id: string; kind: "length_mm" | "number" | "select"; label: string; value: string | number; options?: Option[]; error?: string };
type Section = { id: string; title: string; fields: Field[] };
type Form = { product: string; values: Record<string, unknown>; sections: Section[]; unsupported: boolean };

const selectClass = "flex h-10 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function fieldText(f: Field): string {
  if (f.kind === "select") return f.options?.find((o) => o.value === String(f.value))?.label ?? String(f.value);
  return f.kind === "length_mm" ? `${f.value} mm` : String(f.value);
}

/** Bag summary: every basic field, then advanced fields the visitor changed from the defaults. */
function summarize(form: Form, defaults: Form | null): string[] {
  const [basic, ...advanced] = form.sections;
  const initial = new Map((defaults?.sections ?? []).flatMap((s) => s.fields.map((f) => [f.id, String(f.value)] as const)));
  const lines = (basic?.fields ?? []).map((f) => `${f.label}: ${fieldText(f)}`);
  for (const s of advanced) for (const f of s.fields) if (initial.get(f.id) !== String(f.value)) lines.push(`${s.title.toLowerCase() === f.label.toLowerCase() ? "" : `${s.title} · `}${f.label}: ${fieldText(f)}`);
  return lines;
}

function FieldInput({ field, onChange }: { field: Field; onChange: (id: string, v: string | number) => void }) {
  const id = `cfg-${field.id}`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {field.label}
        {field.kind === "length_mm" ? " (mm)" : ""}
      </Label>
      {field.kind === "select" ? (
        <select id={id} className={selectClass} value={String(field.value)} onChange={(e) => onChange(field.id, e.target.value)}>
          {(field.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          defaultValue={Number(field.value)}
          key={`${field.id}-${field.value}`}
          onBlur={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n) && n !== Number(field.value)) onChange(field.id, n);
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), (e.target as HTMLInputElement).blur())}
        />
      )}
      {field.error ? <p className="text-xs text-destructive">{field.error}</p> : null}
    </div>
  );
}

/**
 * Product page panel: the size and main choices first, everything else under Advanced configuration
 * with sensible defaults, then Add to quote. Products without a configurator are added as listed.
 * No prices are shown: we review each request and email a quote.
 */
export function ProductQuotePanel({ product, quoteSlug }: { product: CatalogProduct; quoteSlug: string | null }) {
  const bag = useQuoteBag();
  const { toast } = useToast();
  const router = useRouter();
  const editId = useSearchParams()?.get("edit") ?? null;
  const editing = useMemo(() => (editId ? bag.items.find((x) => x.id === editId && x.catalogSlug === product.slug) ?? null : null), [editId, bag.items, product.slug]);

  const [form, setForm] = useState<Form | null>(null);
  const [defaults, setDefaults] = useState<Form | null>(null);
  const [configurable, setConfigurable] = useState(Boolean(quoteSlug));
  const [quantity, setQuantity] = useState(1);
  const [details, setDetails] = useState("");
  const [added, setAdded] = useState(false);
  const latest = useRef(0);
  const startedFor = useRef<string | null>(null);

  const load = useCallback(
    async (values?: Record<string, unknown>, change?: Record<string, unknown>) => {
      if (!quoteSlug) return null;
      const n = ++latest.current;
      try {
        const res = await fetch("/api/quote/form", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quoteSlug, values, change }) });
        const json = (await res.json()) as { form?: Form };
        if (n !== latest.current) return null;
        if (!res.ok || !json.form || json.form.unsupported) {
          setConfigurable(false);
          return null;
        }
        setForm(json.form);
        return json.form;
      } catch {
        if (n === latest.current) setConfigurable(false);
        return null;
      }
    },
    [quoteSlug]
  );

  // Start: a new form, or the bag item being edited.
  useEffect(() => {
    const key = `${quoteSlug}|${editing?.id ?? "new"}`;
    if (startedFor.current === key) return;
    startedFor.current = key;
    setQuantity(editing?.quantity ?? 1);
    setDetails(editing?.details ?? "");
    if (!quoteSlug) return;
    void load().then((fresh) => {
      setDefaults(fresh);
      if (editing?.values) void load(editing.values);
    });
  }, [quoteSlug, editing, load]);

  const change = (id: string, value: string | number) => {
    if (!form) return;
    setAdded(false);
    setForm({ ...form, sections: form.sections.map((s) => ({ ...s, fields: s.fields.map((f) => (f.id === id ? { ...f, value } : f)) })) });
    void load(form.values, { [id]: value });
  };

  const hasErrors = form?.sections.some((s) => s.fields.some((f) => f.error)) ?? false;
  const waiting = configurable && !form;

  function addToQuote() {
    const item: Omit<QuoteBagItem, "id"> = {
      catalogSlug: product.slug,
      name: product.name,
      image: getCatalogProductCover(product) || undefined,
      path: product.path,
      quantity,
      ...(configurable && form && quoteSlug
        ? { quoteSlug, values: form.values, summary: summarize(form, defaults) }
        : { summary: details.trim() ? [details.trim()] : ["As listed"], details: details.trim() || undefined }),
    };
    if (editing) {
      bag.update(editing.id, item);
      toast({ title: "Quote list updated", description: product.name });
      router.replace(product.path, { scroll: false });
    } else if (!bag.add(item)) {
      toast({ title: "Your quote list is full", description: "Send this request first, then start another.", variant: "destructive" });
      return;
    } else {
      trackGenerateLead({ method: "add_to_quote", project_type: configurable ? "configured" : "catalog" });
      toast({
        title: "Added to your quote list",
        description: `${product.name} × ${quantity}`,
        action: (
          <ToastAction altText="View quote list" onClick={() => bag.setDrawerOpen(true)}>
            View list
          </ToastAction>
        ),
      });
    }
    setAdded(true);
  }

  const [basic, ...advanced] = form?.sections ?? [];

  return (
    <div id="quote" className="scroll-mt-28 space-y-4">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-foreground">{editing ? "Edit item in your quote" : "Request a quote"}</h2>
        <p className="text-xs text-muted-foreground">
          {configurable ? "Choose the size. Other options use our standard build unless you change them." : "Add this product to your quote list. Add more products, then send one request."}
        </p>
      </div>

      {waiting ? <p className="text-sm text-muted-foreground">Loading options…</p> : null}

      {configurable && basic ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {basic.fields.map((f) => (
              <FieldInput key={f.id} field={f} onChange={change} />
            ))}
          </div>
          {advanced.length ? (
            <details className="group rounded-lg border border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-medium">
                Advanced configuration
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-4 border-t border-border px-3 py-3">
                {advanced.map((s) => (
                  <fieldset key={s.id} className="space-y-3">
                    <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s.title}</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {s.fields.map((f) => (
                        <FieldInput key={f.id} field={f} onChange={change} />
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      {!configurable ? (
        <div className="space-y-1.5">
          <Label htmlFor="quote-details">Notes (optional)</Label>
          <Textarea id="quote-details" rows={2} value={details} onChange={(e) => (setDetails(e.target.value), setAdded(false))} placeholder="Size, finish or anything else" />
        </div>
      ) : null}

      <div className="flex items-end gap-3">
        <div className="space-y-1.5">
          <Label>Quantity</Label>
          <QuantityStepper value={quantity} onChange={(n) => (setQuantity(n), setAdded(false))} label={product.name} />
        </div>
        <Button type="button" className="flex-1" disabled={waiting || hasErrors} onClick={addToQuote}>
          {added ? (
            <>
              <Check className="mr-1.5 h-4 w-4" /> {editing ? "Updated" : "Added"}
            </>
          ) : editing ? (
            "Update item"
          ) : (
            "Add to quote"
          )}
        </Button>
      </div>

      {added && !editing ? (
        <div className="flex flex-wrap gap-2 text-sm">
          <Button type="button" variant="outline" size="sm" onClick={() => bag.setDrawerOpen(true)}>
            View quote list ({bag.count})
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/quote">Request quote now</Link>
          </Button>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">No payment now. We review every request and email you a quote with price and lead time.</p>
    </div>
  );
}
