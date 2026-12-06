import { NextResponse } from "next/server";
import { z } from "zod";
import { callQuoteService, quoteServiceConfigured } from "@/lib/quote/service";
import { quoteSlugForCatalogSlug } from "@/lib/quote/products";

export const runtime = "nodejs";

const Body = z.object({
  catalogSlug: z.string().max(120),
  values: z.record(z.string().max(80), z.unknown()).optional(),
  change: z.record(z.string().max(80), z.unknown()).optional(),
});

/** The product's configurator form, built by the quote service. */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  const productSlug = quoteSlugForCatalogSlug(body.data.catalogSlug);
  if (!productSlug || !quoteServiceConfigured()) return NextResponse.json({ ok: false, error: "Not available." }, { status: 404 });
  const { status, json } = await callQuoteService("/api/website-quote/form", { productSlug, values: body.data.values, change: body.data.change });
  return NextResponse.json(json ?? { ok: false, error: "Unexpected response." }, { status: status === 401 ? 502 : status });
}
