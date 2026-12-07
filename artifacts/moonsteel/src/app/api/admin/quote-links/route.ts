import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/requireAdminApi";
import { callQuoteService, quoteServiceConfigured } from "@/lib/quote/service";

export const runtime = "nodejs";

/** Admin: configurator products available in the quote service, and this product's link. */
export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const productId = new URL(request.url).searchParams.get("productId");
  let products: { slug: string; name: string; configurable: boolean }[] = [];
  let serviceError: string | null = null;
  if (quoteServiceConfigured()) {
    const { status, json } = await callQuoteService("/api/website-quote/products", {});
    if (status === 200 && (json as { ok?: boolean })?.ok) products = (json as { products: typeof products }).products;
    else serviceError = "The quote service did not answer. Check QUOTE_SERVICE_URL, the key and the company id.";
  } else serviceError = "The quote service is not set up (QUOTE_SERVICE_URL, QUOTE_SERVICE_KEY, QUOTE_COMPANY_ID).";

  let linked: string | null = null;
  if (productId) {
    const { data } = await auth.ctx.supabase.from("catalog_quote_links").select("quote_product_slug").eq("catalog_product_id", productId).maybeSingle();
    linked = (data?.quote_product_slug as string | undefined) ?? null;
  }
  return NextResponse.json({ products, linked, serviceError });
}

const Put = z.object({ productId: z.string().uuid(), quoteSlug: z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/).nullable() });

/** Admin: link a catalog product to a configurator, or remove the link (null). */
export async function PUT(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const body = Put.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { productId, quoteSlug } = body.data;
  const { error } = quoteSlug
    ? await auth.ctx.supabase.from("catalog_quote_links").upsert({ catalog_product_id: productId, quote_product_slug: quoteSlug, updated_at: new Date().toISOString() })
    : await auth.ctx.supabase.from("catalog_quote_links").delete().eq("catalog_product_id", productId);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
