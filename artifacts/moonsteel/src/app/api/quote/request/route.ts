import { NextResponse } from "next/server";
import { z } from "zod";
import { callQuoteService, quoteServiceConfigured } from "@/lib/quote/service";
import { quoteSlugForCatalogSlug } from "@/lib/quote/products";

export const runtime = "nodejs";

const Body = z.object({
  catalogSlug: z.string().max(120),
  idempotencyKey: z.string().min(8).max(100),
  values: z.record(z.string().max(80), z.unknown()),
  quantity: z.number().int().min(1).max(1000).default(1),
  customer: z.object({
    name: z.string().trim().min(2).max(160),
    email: z.string().trim().email().max(200),
    phone: z.string().trim().min(10).max(40),
    company: z.string().trim().max(160).optional(),
    city: z.string().trim().max(80).optional(),
  }),
  message: z.string().trim().max(2000).optional(),
  /** Hidden field: empty for people. */
  website: z.string().optional(),
});

/** Sends a quote request to the quote service, which leaves a Draft estimate for review. The key never reaches the browser. */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, code: "invalid", error: "Please check your details." }, { status: 400 });
  const productSlug = quoteSlugForCatalogSlug(body.data.catalogSlug);
  if (!productSlug || !quoteServiceConfigured()) return NextResponse.json({ ok: false, code: "not_found", error: "Not available." }, { status: 404 });

  const { catalogSlug: _catalog, website, ...rest } = body.data;
  void _catalog;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const { status, json } = await callQuoteService("/api/website-quote", { ...rest, productSlug, hp: website ?? "" }, ip);
  return NextResponse.json(json ?? { ok: false, error: "Unexpected response." }, { status: status === 401 || status === 403 ? 502 : status });
}
