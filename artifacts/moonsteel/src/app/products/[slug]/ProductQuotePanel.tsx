"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { trackGenerateLead } from "@/lib/analytics/gtag";
import { getCatalogProductCover } from "@/features/catalog/paths";
import type { CatalogProduct } from "@/features/catalog/types";
import { QuantityStepper } from "@/features/quote-bag/QuantityStepper";
import { useQuoteBag } from "@/features/quote-bag/QuoteBagProvider";
import type { QuoteBagItem } from "@/features/quote-bag/types";
import { specFromForm, specLines } from "@/features/quote-bag/spec";
import { UnitSwitcher } from "@/features/quote-bag/UnitSwitcher";
import { useLengthUnit } from "@/features/quote-bag/useLengthUnit";
import { fromMm, toMm, UNIT_LABEL, type LengthUnit } from "@/lib/quote/units";
import { catalogSpecLines } from "@/lib/quote/plain";
import { presetActive, presetsFor, presetWith, type SizePreset } from "@/lib/quote/size-presets";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };
type Field = { id: string; kind: "length_mm" | "number" | "select"; label: string; value: string | number; options?: Option[]; error?: string };
type Section = { id: string; title: string; fields: Field[] };
export type Form = { product: string; values: Record<string, unknown>; sections: Section[]; unsupported: boolean };

/** Radix Select cannot hold an empty value; "none" choices travel as this and are mapped back. */
const EMPTY = "__none__";

function FieldInput({ field, unit, onChange }: { field: Field; unit: LengthUnit; onChange: (id: string, v: string | number) => void }) {
  const id = `cfg-${field.id}`;
  const isLength = field.kind === "length_mm";
  // Lengths are shown and typed in the visitor's unit and sent in millimetres.
  const shown = isLength ? fromMm(Number(field.value), unit) : Number(field.value);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {field.label}
        {isLength ? ` (${UNIT_LABEL[unit]})` : ""}
      </Label>
      {field.kind === "select" ? (
        <Select value={String(field.value) || EMPTY} onValueChange={(v) => onChange(field.id, v === EMPTY ? "" : v)}>
          <SelectTrigger id={id} className="layer-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((o) => (
              <SelectItem key={o.value || EMPTY} value={o.value || EMPTY}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={id}
          className="layer-1"
          type="number"
          inputMode={isLength && unit !== "mm" ? "decimal" : "numeric"}
          step="any"
          min={0}
          defaultValue={shown}
          key={`${field.id}-${field.value}-${unit}`}
          onBlur={(e) => {
            const typed = Number(e.target.value);
            if (!Number.isFinite(typed) || typed === shown) return;
            const n = isLength ? toMm(typed, unit) : typed;
            if (n !== Number(field.value)) onChange(field.id, n);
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
export function ProductQuotePanel({
  product,
  quoteSlug,
  preset,
  initialForm,
}: {
  product: CatalogProduct;
  quoteSlug: string | null;
  preset?: Record<string, unknown>;
  /** The starting form, built with the page so options show at once (null: load it here). */
  initialForm?: Form | null;
}) {
  const bag = useQuoteBag();
  const { toast } = useToast();
  const router = useRouter();
  const editId = useSearchParams()?.get("edit") ?? null;
  const editing = useMemo(() => (editId ? bag.items.find((x) => x.id === editId && x.catalogSlug === product.slug) ?? null : null), [editId, bag.items, product.slug]);

  const [unit] = useLengthUnit();
  const [form, setForm] = useState<Form | null>(initialForm && !initialForm.unsupported ? initialForm : null);
  const [configurable, setConfigurable] = useState(Boolean(quoteSlug) && !initialForm?.unsupported);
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
    // An edited item opens with its saved values; a new one with the form built with the page, else
    // its preset (e.g. no undershelf) is loaded here.
    if (editing?.values) void load(editing.values);
    else if (initialForm && !initialForm.unsupported) setForm(initialForm);
    else void load(undefined, preset && Object.keys(preset).length ? preset : undefined);
  }, [quoteSlug, editing, load, preset, initialForm]);

  const change = (id: string, value: string | number) => {
    if (!form) return;
    setAdded(false);
    setForm({ ...form, sections: form.sections.map((s) => ({ ...s, fields: s.fields.map((f) => (f.id === id ? { ...f, value } : f)) })) });
    void load(form.values, { [id]: value });
  };

  /** A "Common sizes" button: all its sizes at once, then the form rules run as for a typed change. */
  const applySize = (preset: SizePreset) => {
    if (!form) return;
    setAdded(false);
    setForm({ ...form, sections: form.sections.map((s) => ({ ...s, fields: s.fields.map((f) => (f.id in preset ? { ...f, value: preset[f.id]! } : f)) })) });
    void load(form.values, { ...presetWith(product.slug, preset), ...preset });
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
        ? { quoteSlug, values: form.values, spec: specFromForm(form), summary: specLines(specFromForm(form), "mm") }
        : {
            // No configurator: the website description is what they are asking for.
            summary: [...catalogSpecLines(product.details ?? ""), ...(details.trim() ? [`Notes: ${details.trim()}`] : [])],
            details: details.trim() || undefined,
          }),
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
  const sizeFields = basic?.fields.filter((f) => f.kind === "length_mm") ?? [];
  const otherBasic = basic?.fields.filter((f) => f.kind !== "length_mm") ?? [];
  const sizePresets = presetsFor(quoteSlug, sizeFields.map((f) => f.id), product.slug);
  /** "48 × 24 × 34 in", in the form's size order and the visitor's unit (inches to the half, as sizes are whole mm). */
  const presetLength = (mm: number) => (unit === "in" ? Math.round((mm / 25.4) * 2) / 2 : fromMm(mm, unit));
  const sizeLabel = (p: SizePreset) =>
    `${sizeFields.filter((f) => f.id in p).map((f) => presetLength(p[f.id]!)).join(" × ")} ${UNIT_LABEL[unit]}`;

  return (
    <div id="quote" className="scroll-mt-28 space-y-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">{editing ? "Edit item in your quote" : "Request a quote"}</h2>
          {configurable ? <UnitSwitcher /> : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {configurable ? "Choose the size. Other options use our standard build unless you change them." : "Add this product to your quote list. Add more products, then send one request."}
        </p>
      </div>

      {waiting ? <p className="text-sm text-muted-foreground">Loading options…</p> : null}

      {configurable && basic ? (
        <div className="space-y-4">
          {sizePresets.length ? (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Common sizes</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common sizes">
                {sizePresets.map((p) => {
                  const on = form ? presetActive(p, form.values) : false;
                  return (
                    <button
                      key={JSON.stringify(p)}
                      type="button"
                      aria-pressed={on}
                      onClick={() => applySize(p)}
                      className={cn(
                        "min-h-7 rounded border px-2 text-xs font-medium tabular-nums transition-colors",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary hover:text-foreground"
                      )}
                    >
                      {sizeLabel(p)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          {/* Length, width and height side by side; other main choices below. */}
          {sizeFields.length ? (
            <div className={sizeFields.length >= 3 ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}>
              {sizeFields.map((f) => (
                <FieldInput key={f.id} field={f} unit={unit} onChange={change} />
              ))}
            </div>
          ) : null}
          {otherBasic.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {otherBasic.map((f) => (
                <FieldInput key={f.id} field={f} unit={unit} onChange={change} />
              ))}
            </div>
          ) : null}
          {advanced.length ? (
            <div className="space-y-1.5 rounded-lg border border-border px-3 py-2.5" aria-live="polite">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your selected options</p>
              <ul className="space-y-0.5 text-xs text-foreground">
                {specLines(specFromForm({ sections: advanced }), unit, { sizeFirst: false }).map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {advanced.length ? (
            <details className="group layer-1 rounded-lg">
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
                        <FieldInput key={f.id} field={f} unit={unit} onChange={change} />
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
          <Textarea id="quote-details" className="layer-1" rows={2} value={details} onChange={(e) => (setDetails(e.target.value), setAdded(false))} placeholder="Size, finish or anything else" />
        </div>
      ) : null}

      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5">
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
