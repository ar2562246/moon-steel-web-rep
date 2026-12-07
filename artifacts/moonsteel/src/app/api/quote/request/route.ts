import { NextResponse } from "next/server";
import { z } from "zod";
import { getCatalogProductBySlug } from "@/features/catalog/queries";
import { callQuoteService, quoteServiceConfigured } from "@/lib/quote/service";
import { quoteSlugAllowed } from "@/lib/quote/products";
import { plainDetails } from "@/lib/quote/plain";
import { publicDb } from "@/lib/quote/public-db";
import { getSiteUrl } from "@/lib/site";

export const runtime = "nodejs";

const SLUG = /^[a-z0-9][a-z0-9_-]{0,119}$/;
const Item = z.object({
  catalogSlug: z.string().regex(SLUG),
  name: z.string().trim().min(1).max(160),
  /** Set for products with a configurator. */
  quoteSlug: z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/).optional(),
  values: z.record(z.string().max(80), z.unknown()).optional(),
  details: z.string().trim().max(1000).optional(),
  quantity: z.number().int().min(1).max(1000),
});

const Body = z.object({
  idempotencyKey: z.string().min(8).max(100),
  items: z.array(Item).min(1).max(20),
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

/** Sends the quote bag to the quote service, which leaves one Draft estimate for review. The key never reaches the browser. */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, code: "invalid", error: "Please check your details." }, { status: 400 });
  if (!quoteServiceConfigured()) return NextResponse.json({ ok: false, code: "error", error: "Quote requests are not available right now. Please call or WhatsApp us." }, { status: 503 });

  const db = publicDb();
  const site = getSiteUrl().replace(/\/$/, "");
  const items = [];
  for (const [i, item] of body.data.items.entries()) {
    if (item.quoteSlug) {
      if (!item.values || !(await quoteSlugAllowed(db, item.quoteSlug))) {
        return NextResponse.json({ ok: false, code: "not_found", error: `${item.name} can no longer be configured. Remove it and add it again.`, item: i }, { status: 400 });
      }
      items.push({ productSlug: item.quoteSlug, values: item.values, quantity: item.quantity });
      continue;
    }
    // Plain product: name, reference and description come from the catalog, not the browser.
    const product = db ? await getCatalogProductBySlug(db, item.catalogSlug).catch(() => null) : null;
    items.push({
      name: product?.name ?? item.name,
      reference: [product?.sku, `${site}/products/${item.catalogSlug}`].filter(Boolean).join(" · "),
      details: plainDetails(product?.details, item.details),
      quantity: item.quantity,
    });
  }

  const { website, idempotencyKey, customer, message } = body.data;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const { status, json } = await callQuoteService("/api/website-quote", { idempotencyKey, items, customer, message, hp: website ?? "" }, ip);
  return NextResponse.json(json ?? { ok: false, error: "Unexpected response." }, { status: status === 401 || status === 403 ? 502 : status });
}
