/**
 * Link2Tax quote service (the price is calculated there, never in the browser).
 * Server env: QUOTE_SERVICE_URL (e.g. https://app.link2tax.com), QUOTE_SERVICE_KEY, QUOTE_COMPANY_ID.
 * The key stays on the server.
 */
export function quoteServiceConfigured(): boolean {
  return Boolean(process.env.QUOTE_SERVICE_URL && process.env.QUOTE_SERVICE_KEY && process.env.QUOTE_COMPANY_ID);
}

export async function callQuoteService(path: "/api/website-quote" | "/api/website-quote/form" | "/api/website-quote/products", body: unknown, forwardedFor?: string | null): Promise<{ status: number; json: unknown }> {
  const base = (process.env.QUOTE_SERVICE_URL ?? "").replace(/\/$/, "");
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
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return { status: 503, json: { ok: false, error: "The quote service is not reachable right now." } };
  }
}
