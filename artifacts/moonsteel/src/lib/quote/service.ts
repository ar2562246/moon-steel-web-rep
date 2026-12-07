/**
 * Link2Tax quote service (the price is calculated there, never in the browser).
 * Server env: QUOTE_SERVICE_URL (e.g. https://app.link2tax.com), QUOTE_SERVICE_KEY, QUOTE_COMPANY_ID.
 * The key stays on the server.
 */
export function quoteServiceConfigured(): boolean {
  return Boolean(process.env.QUOTE_SERVICE_URL && process.env.QUOTE_SERVICE_KEY && process.env.QUOTE_COMPANY_ID);
}

/**
 * Base address without a trailing slash. A public http:// address is sent as https://: the http→https
 * redirect would drop the Authorization header and every request would be refused.
 */
export function serviceBase(raw: string | undefined): string {
  const url = (raw ?? "").trim().replace(/\/+$/, "");
  return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url) ? url : url.replace(/^http:\/\//i, "https://");
}

export async function callQuoteService(path: "/api/website-quote" | "/api/website-quote/form" | "/api/website-quote/products", body: unknown, forwardedFor?: string | null, opts: { revalidate?: number } = {}): Promise<{ status: number; json: unknown }> {
  const base = serviceBase(process.env.QUOTE_SERVICE_URL);
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.QUOTE_SERVICE_KEY}`,
        "X-Company-Id": process.env.QUOTE_COMPANY_ID ?? "",
        ...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}),
      },
      body: JSON.stringify(body),
      // Live requests are never cached; a product page's first form is kept as long as the page (ISR).
      ...(opts.revalidate ? { next: { revalidate: opts.revalidate } } : { cache: "no-store" as const }),
      signal: AbortSignal.timeout(20_000),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return { status: 503, json: { ok: false, error: "The quote service is not reachable right now." } };
  }
}
