"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { trackGenerateLead } from "@/lib/analytics/gtag";
import { QuoteBagItemRow } from "@/features/quote-bag/QuoteBagItemRow";
import { UnitSwitcher } from "@/features/quote-bag/UnitSwitcher";
import { useQuoteBag } from "@/features/quote-bag/QuoteBagProvider";

type Sent = { reference: string; items: { product: string; description: string; quantity: number }[] };

/** The quote list in full, the visitor's details, and one Send. Nothing is priced here. */
export function QuoteRequestView() {
  const { items, count, clear } = useQuoteBag();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [progress, setProgress] = useState(0);
  const key = useRef("");

  // While sending: move steadily toward 90%; the last part fills when the reply arrives.
  useEffect(() => {
    if (!busy) return;
    setProgress(8);
    const timer = window.setInterval(() => setProgress((p) => (p < 90 ? p + Math.max(1, (90 - p) / 12) : p)), 200);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    key.current = crypto.randomUUID();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (items.length === 0) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/quote/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: key.current,
          items: items.map((it) => ({
            catalogSlug: it.catalogSlug,
            name: it.name,
            quoteSlug: it.quoteSlug,
            values: it.values,
            details: it.details,
            quantity: it.quantity,
          })),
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
      const json = (await res.json().catch(() => null)) as ({ ok?: boolean; error?: string; item?: number } & Partial<Sent>) | null;
      if (!res.ok || !json?.ok) {
        const which = typeof json?.item === "number" && items[json.item] ? `${items[json.item]!.name}: ` : "";
        throw new Error(`${which}${json?.error || "Could not send your request. Please call or WhatsApp us."}`);
      }
      trackGenerateLead({ method: "quote_request", project_type: `${items.length}_products` });
      setProgress(100);
      await new Promise((r) => window.setTimeout(r, 350));
      setSent({ reference: json.reference ?? "", items: json.items ?? [] });
      clear();
      key.current = crypto.randomUUID();
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your request.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <main className="container mx-auto max-w-2xl px-4 pb-24 pt-28 md:px-6">
        <div className="space-y-4 layer-2 rounded-xl p-6 md:p-8">
          <CheckCircle2 className="h-8 w-8 text-primary" />
          <h1 className="text-2xl font-display font-semibold">Request received{sent.reference ? `: ${sent.reference}` : ""}</h1>
          <p className="text-muted-foreground">Thank you. We will review your list and email you a quote with price and lead time, usually within one working day.</p>
          {sent.items.length ? (
            <ul className="layer-1 divide-y divide-border rounded-lg">
              {sent.items.map((it, i) => (
                <li key={i} className="space-y-1 p-3">
                  <p className="text-sm font-semibold">
                    {it.product} × {it.quantity}
                  </p>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground">{it.description}</pre>
                </li>
              ))}
            </ul>
          ) : null}
          <Button asChild variant="outline">
            <Link href="/products">Back to products</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="container mx-auto px-4 pb-24 pt-28 md:px-6">
      <h1 className="mb-6 text-3xl font-display font-semibold">Request a quote</h1>
      {items.length === 0 ? (
        <div className="max-w-xl space-y-4 layer-2 rounded-xl p-6 md:p-8">
          <p className="text-muted-foreground">Your quote list is empty. Open any product, choose the size and options, and press Add to quote.</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/products">Browse products</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/contact">Send a general enquiry</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:items-start">
          <section aria-label="Quote list" className="layer-2 rounded-xl p-6 md:p-8">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-xl font-display font-semibold">Your quote list</h2>
                <p className="text-sm text-muted-foreground">
                  {items.length} {items.length === 1 ? "product" : "products"} · {count} {count === 1 ? "item" : "items"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <UnitSwitcher />
                <Link href="/products" className="text-sm text-primary hover:underline">
                  Add more products
                </Link>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <QuoteBagItemRow key={item.id} item={item} />
              ))}
            </ul>
          </section>

          <form onSubmit={onSubmit} className="layer-2 space-y-4 rounded-xl p-6 md:p-8 lg:sticky lg:top-28">
            <h2 className="text-xl font-display font-semibold">Your details</h2>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
            <div className="space-y-1.5">
              <Label htmlFor="q-name">Name</Label>
              <Input className="layer-1" id="q-name" name="fullName" required minLength={2} autoComplete="name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-email">Email</Label>
              <Input className="layer-1" id="q-email" name="email" type="email" required autoComplete="email" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-phone">Phone</Label>
              <Input className="layer-1" id="q-phone" name="phone" required minLength={10} autoComplete="tel" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="q-company">Company</Label>
                <Input className="layer-1" id="q-company" name="company" required minLength={2} autoComplete="organization" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="q-city">City / delivery</Label>
                <Input className="layer-1" id="q-city" name="city" required minLength={2} autoComplete="address-level2" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-notes">Notes</Label>
              <Textarea className="layer-1" id="q-notes" name="notes" rows={3} placeholder="Delivery date, site details or anything else" />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {busy ? (
              <div className="space-y-1.5" role="status" aria-live="polite">
                <Progress value={progress} aria-label="Sending your request" />
                <p className="text-xs text-muted-foreground">{progress < 60 ? "Sending your request…" : "Preparing your quote request…"}</p>
              </div>
            ) : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Sending…" : `Send quote request (${count})`}
            </Button>
            <p className="text-xs text-muted-foreground">No payment now. We reply by email with a quote.</p>
          </form>
        </div>
      )}
    </main>
  );
}
