"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type QuoteProduct = { slug: string; name: string; configurable: boolean };

/** Admin: which configurator (from the Link2Tax quote service) this product uses on its page. */
export function ProductQuoteLink({ productId }: { productId: string }) {
  const { toast } = useToast();
  const [products, setProducts] = useState<QuoteProduct[]>([]);
  const [linked, setLinked] = useState<string>("");
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetch(`/api/admin/quote-links?productId=${encodeURIComponent(productId)}`)
      .then((r) => r.json())
      .then((d: { products?: QuoteProduct[]; linked?: string | null; serviceError?: string | null }) => {
        if (cancelled) return;
        setProducts(d.products ?? []);
        setLinked(d.linked ?? "");
        setServiceError(d.serviceError ?? null);
      })
      .catch(() => !cancelled && setServiceError("Could not load configurators."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [productId]);

  async function save(next: string) {
    setSaving(true);
    const prev = linked;
    setLinked(next);
    try {
      const res = await fetch("/api/admin/quote-links", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, quoteSlug: next || null }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error || "Could not save.");
      toast({ title: next ? "Configurator linked" : "Configurator removed", description: "The product page updates within the hour." });
    } catch (e) {
      setLinked(prev);
      toast({ title: "Could not save", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  const known = products.some((p) => p.slug === linked);
  return (
    <section className="space-y-2 rounded-lg border border-border p-3">
      <div>
        <h3 className="text-sm font-semibold">Quote configurator</h3>
        <p className="text-xs text-muted-foreground">
          Link a configurator so visitors choose size and options before adding this product to their quote. Without one, they add it as listed.
        </p>
      </div>
      {loading ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Loading…
        </p>
      ) : (
        <select
          className="flex h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
          value={linked}
          disabled={saving}
          onChange={(e) => void save(e.target.value)}
          aria-label="Quote configurator"
        >
          <option value="">No configurator (add as listed)</option>
          {products.map((p) => (
            <option key={p.slug} value={p.slug} disabled={!p.configurable}>
              {p.name}
              {p.configurable ? "" : " (not available on the website yet)"}
            </option>
          ))}
          {linked && !known ? <option value={linked}>{linked} (not switched on in Link2Tax)</option> : null}
        </select>
      )}
      {serviceError ? <p className="text-xs text-destructive">{serviceError}</p> : null}
    </section>
  );
}
