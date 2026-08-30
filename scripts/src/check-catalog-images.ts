/**
 * Find broken catalog product image URLs in Supabase.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

config({ path: path.join(repoRoot, ".env.local") });
config({ path: path.join(repoRoot, "artifacts/moonsteel/.env.local"), override: false });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

async function checkUrl(url: string) {
  if (!url?.trim()) return { status: 0, ok: false };
  try {
    const res = await fetch(url, { method: "HEAD" });
    return { status: res.status, ok: res.ok };
  } catch {
    return { status: 0, ok: false };
  }
}

async function main() {
  const { data, error } = await supabase
    .from("catalog_products")
    .select("slug,name,image_url,image_urls,published")
    .order("slug");
  if (error) throw error;

  const broken: Array<{ slug: string; index: number; url: string; status: number }> = [];
  const staleOldUrls: Array<{ slug: string; index: number; url: string }> = [];

  for (const product of data ?? []) {
    const urls = product.image_urls?.length
      ? product.image_urls
      : product.image_url
        ? [product.image_url]
        : [];

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const { status, ok } = await checkUrl(url);
      if (!ok) broken.push({ slug: product.slug, index: i + 1, url, status });
      if (url.includes("supabase.co") && !url.includes("-web43")) {
        staleOldUrls.push({ slug: product.slug, index: i + 1, url });
      }
    }
  }

  console.log(JSON.stringify({ broken: broken.length, staleOldUrls: staleOldUrls.length }, null, 2));
  if (broken.length) {
    console.log("\n--- BROKEN ---");
    for (const row of broken.slice(0, 30)) {
      console.log(`${row.slug} #${row.index} HTTP ${row.status}`);
      console.log(`  ${row.url}\n`);
    }
  }
  if (staleOldUrls.length) {
    console.log("\n--- STALE (not web43, may still work) ---");
    for (const row of staleOldUrls.slice(0, 20)) {
      console.log(`${row.slug} #${row.index}: ${row.url.slice(-80)}`);
    }
    if (staleOldUrls.length > 20) console.log(`... and ${staleOldUrls.length - 20} more`);
  }
}

main().catch(console.error);
