import { NextResponse } from "next/server";
import { z } from "zod";
import { callQuoteService, quoteServiceConfigured } from "@/lib/quote/service";
import { quoteSlugAllowed } from "@/lib/quote/products";
import { publicDb } from "@/lib/quote/public-db";

export const runtime = "nodejs";

const Body = z.object({
  quoteSlug: z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/),
  values: z.record(z.string().max(80), z.unknown()).optional(),
  change: z.record(z.string().max(80), z.unknown()).optional(),
});

/** A product's configurator form, built by the quote service (no prices). */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  if (!quoteServiceConfigured() || !(await quoteSlugAllowed(publicDb(), body.data.quoteSlug))) {
    return NextResponse.json({ ok: false, error: "Not available." }, { status: 404 });
  }
  const { status, json } = await callQuoteService("/api/website-quote/form", { productSlug: body.data.quoteSlug, values: body.data.values, change: body.data.change });
  return NextResponse.json(json ?? { ok: false, error: "Unexpected response." }, { status: status === 401 ? 502 : status });
}
