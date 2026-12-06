"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trackGenerateLead } from "@/lib/analytics/gtag";

type Option = { value: string; label: string };
type Field = {
  id: string;
  kind: "length_mm" | "number" | "select";
  label: string;
  value: string | number;
  options?: Option[];
  help?: string;
  error?: string;
};
type Form = { product: string; values: Record<string, unknown>; sections: { id: string; title: string; fields: Field[] }[]; unsupported: boolean };

const selectClass =
  "flex h-10 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/**
 * Configurator: the form comes from the quote service (sizes, materials, options), the visitor sends
 * the request, and we reply with the specification and a reference. No price is shown here.
 */
export function ProductQuoteForm({ catalogSlug }: { catalogSlug: string }) {
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; description: string } | null>(null);
  const key = useRef<string>("");
  const latest = useRef(0);

  const load = useCallback(
    async (values?: Record<string, unknown>, change?: Record<string, unknown>) => {
      const n = ++latest.current;
      try {
        const res = await fetch("/api/quote/form", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ catalogSlug, values, change }),
        });
        const json = (await res.json()) as { ok?: boolean; form?: Form };
        if (n !== latest.current) return;
        if (!res.ok || !json.form || json.form.unsupported) return setLoadError(true);
        setForm(json.form);
      } catch {
        if (n === latest.current) setLoadError(true);
      }
    },
    [catalogSlug]
  );

  useEffect(() => {
    key.current = crypto.randomUUID();
    void load();
  }, [load]);

  if (loadError) return null; // The plain "Buy" form stays the way to order.
  if (!form) return <p className="text-sm text-muted-foreground">Loading options…</p>;

  const change = (id: string, value: string | number) => {
    // Show the new value at once; the server then rules on dependent fields.
    setForm({ ...form, sections: form.sections.map((s) => ({ ...s, fields: s.fields.map((f) => (f.id === id ? { ...f, value } : f)) })) });
    void load(form.values, { [id]: value });
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/quote/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catalogSlug,
          idempotencyKey: key.current,
          values: form.values,
          quantity: Number(data.get("quantity") || 1),
          customer: {
            name: String(data.get("fullName") ?? ""),
            email: String(data.get("email") ?? ""),
            phone: String(data.get("phone") ?? ""),
            company: String(data.get("company") ?? "") || undefined,
            city: String(data.get("city") ?? "") || undefined,
          },
          message: String(data.get("notes") ?? "") || undefined,
          website: String(data.get("website") ?? ""),
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; reference?: string; description?: string; error?: string } | null;
      if (!res.ok || !json?.ok) throw new Error(json?.error || "Could not send your request. Call or WhatsApp us.");
      trackGenerateLead({ method: "product_quote", project_type: "configurator-quote" });
      setDone({ reference: json.reference ?? "", description: json.description ?? "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your request.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-2 rounded-lg border border-border bg-background/70 px-3 py-3 text-sm">
        <p className="font-semibold text-foreground">Request received{done.reference ? `: ${done.reference}` : ""}</p>
        <p className="text-muted-foreground">We will review it and send you a quote by email.</p>
        {done.description ? <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground">{done.description}</pre> : null}
      </div>
    );
  }

  return (
    <form id="configure" className="scroll-mt-28 space-y-4" onSubmit={onSubmit}>
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-foreground">Configure and request a quote</h2>
        <p className="text-xs text-muted-foreground">Choose your size and options. We review every request and email you a quote.</p>
      </div>
      {form.sections.map((section) => (
        <fieldset key={section.id} className="space-y-3">
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{section.title}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {section.fields.map((f) => {
              const id = `cfg-${f.id}`;
              return (
                <div key={f.id} className="space-y-1.5">
                  <Label htmlFor={id}>{f.label}{f.kind === "length_mm" ? " (mm)" : ""}</Label>
                  {f.kind === "select" ? (
                    <select id={id} className={selectClass} value={String(f.value)} onChange={(e) => change(f.id, e.target.value)}>
                      {(f.options ?? []).map((o) => (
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
                      defaultValue={Number(f.value)}
                      key={`${f.id}-${f.value}`}
                      onBlur={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n !== Number(f.value)) change(f.id, n);
                      }}
                    />
                  )}
                  {f.error ? <p className="text-xs text-destructive">{f.error}</p> : null}
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your details</legend>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cfg-name">Name</Label>
            <Input id="cfg-name" name="fullName" required minLength={2} autoComplete="name" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cfg-phone">Phone</Label>
            <Input id="cfg-phone" name="phone" required minLength={10} autoComplete="tel" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cfg-email">Email</Label>
            <Input id="cfg-email" name="email" type="email" required autoComplete="email" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cfg-company">Company</Label>
            <Input id="cfg-company" name="company" autoComplete="organization" placeholder="Optional" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cfg-qty">Quantity</Label>
            <Input id="cfg-qty" name="quantity" type="number" min={1} defaultValue={1} required />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cfg-city">City / delivery</Label>
            <Input id="cfg-city" name="city" placeholder="Karachi factory collection or your city" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cfg-notes">Notes</Label>
            <Textarea id="cfg-notes" name="notes" rows={3} placeholder="Anything else we should know" />
          </div>
        </div>
      </fieldset>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Sending…" : "Request quote"}
      </Button>
    </form>
  );
}
