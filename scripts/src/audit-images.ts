/**
 * Audit CMS/storage image URLs in Supabase.
 *
 * Usage: corepack pnpm --filter @workspace/scripts exec tsx ./src/audit-images.ts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

config({ path: path.join(repoRoot, ".env.local") });
config({ path: path.join(repoRoot, "artifacts/moonsteel/.env.local"), override: false });

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://moonsteelfab.com").replace(/\/$/, "");

const LIMITS = {
  hero: { maxBytes: 350_000, label: "hero (target ≤350 KB, 1600×900)" },
  logo: { maxBytes: 120_000, label: "logo (target ≤120 KB, 480×160)" },
  product: { maxBytes: 400_000, label: "product (target ≤400 KB, 1200×900)" },
  project: { maxBytes: 400_000, label: "project (target ≤400 KB)" },
  blog: { maxBytes: 400_000, label: "blog cover (target ≤400 KB)" },
  reference: { maxBytes: 600_000, label: "client reference (target ≤600 KB)" },
  clientLogo: { maxBytes: 120_000, label: "client logo (target ≤120 KB)" },
} as const;

type ImageKind = keyof typeof LIMITS;

type ImageRecord = {
  kind: ImageKind;
  entity: string;
  field: string;
  url: string;
};

type AuditResult = ImageRecord & {
  status: number | "skip" | "error";
  bytes: number | null;
  contentType: string | null;
  cacheControl: string | null;
  issues: string[];
};

function absUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("/")) return `${SITE_URL}${trimmed}`;
  return null;
}

function inferKind(record: Omit<ImageRecord, "url"> & { url: string }): ImageKind {
  if (record.kind) return record.kind;
  return "product";
}

async function probeUrl(url: string): Promise<{
  status: number;
  bytes: number | null;
  contentType: string | null;
  cacheControl: string | null;
}> {
  try {
    const head = await fetch(url, { method: "HEAD", redirect: "follow" });
    const cacheControl = head.headers.get("cache-control");
    const contentType = head.headers.get("content-type");
    const contentLength = head.headers.get("content-length");

    if (head.ok && contentLength) {
      return {
        status: head.status,
        bytes: Number(contentLength),
        contentType,
        cacheControl,
      };
    }

    const get = await fetch(url, { method: "GET", redirect: "follow" });
    const buf = await get.arrayBuffer();
    return {
      status: get.status,
      bytes: buf.byteLength,
      contentType: get.headers.get("content-type"),
      cacheControl: get.headers.get("cache-control"),
    };
  } catch {
    return { status: 0, bytes: null, contentType: null, cacheControl: null };
  }
}

function auditRecord(record: ImageRecord, probe: Awaited<ReturnType<typeof probeUrl>>): AuditResult {
  const issues: string[] = [];
  const limit = LIMITS[record.kind];

  if (!record.url.trim()) {
    return { ...record, status: "skip", bytes: null, contentType: null, cacheControl: null, issues: ["empty url"] };
  }

  if (probe.status === 0) issues.push("fetch failed");
  else if (probe.status >= 400) issues.push(`HTTP ${probe.status}`);

  if (probe.bytes !== null && probe.bytes > limit.maxBytes) {
    issues.push(`oversized (${formatBytes(probe.bytes)} > ${formatBytes(limit.maxBytes)})`);
  }

  if (record.url.includes("supabase.co/storage/")) {
    const cc = probe.cacheControl ?? "";
    const maxAgeMatch = cc.match(/max-age=(\d+)/);
    const maxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : 0;
    if (maxAge > 0 && maxAge < 86_400) issues.push(`short cache (max-age=${maxAge}s, re-upload for 1yr cache)`);
    if (!record.url.includes("-web-hero") && record.kind === "hero") {
      issues.push("hero not using web-hero optimized filename");
    }
    if (!record.url.includes("-web-logo") && record.kind === "logo") {
      issues.push("logo not using web-logo optimized filename");
    }
    if (!record.url.includes("-web-43") && (record.kind === "product" || record.kind === "project")) {
      issues.push("not using web-43 optimized filename (may be WC import original)");
    }
  } else if (record.url.startsWith("/images/")) {
    issues.push("served from Vercel /public (counts toward Vercel egress if large PNG)");
  } else if (!record.url.startsWith("http")) {
    issues.push("relative/local path — verify file exists");
  }

  if (probe.contentType?.includes("png") && probe.bytes !== null && probe.bytes > 200_000) {
    issues.push("large PNG — prefer JPG/WebP");
  }

  return {
    ...record,
    status: probe.status || "error",
    bytes: probe.bytes,
    contentType: probe.contentType,
    cacheControl: probe.cacheControl,
    issues,
  };
}

function formatBytes(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} MB`;
  if (n >= 1000) return `${Math.round(n / 1000)} KB`;
  return `${n} B`;
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const records: ImageRecord[] = [];

  const { data: heroImages } = await supabase
    .from("hero_images")
    .select("slot,label,image_url")
    .order("slot");
  for (const row of heroImages ?? []) {
    records.push({
      kind: "hero",
      entity: `hero slot ${row.slot}${row.label ? ` (${row.label})` : ""}`,
      field: "image_url",
      url: row.image_url,
    });
  }

  const { data: customerLogos } = await supabase.from("customer_logos").select("id,image_url");
  for (const row of customerLogos ?? []) {
    records.push({
      kind: "logo",
      entity: `customer_logo ${row.id.slice(0, 8)}`,
      field: "image_url",
      url: row.image_url,
    });
  }

  const { data: products } = await supabase
    .from("catalog_products")
    .select("slug,name,image_url,image_urls,published");
  for (const row of products ?? []) {
    const urls = row.image_urls?.length ? row.image_urls : row.image_url ? [row.image_url] : [];
    urls.forEach((url: string, index: number) => {
      records.push({
        kind: "product",
        entity: `product ${row.slug}${row.published ? "" : " [draft]"} #${index + 1}`,
        field: index === 0 ? "image_url" : `image_urls[${index}]`,
        url,
      });
    });
    if (urls.length === 0) {
      records.push({
        kind: "product",
        entity: `product ${row.slug}${row.published ? "" : " [draft]"}`,
        field: "image_url",
        url: "",
      });
    }
  }

  const { data: projects } = await supabase
    .from("projects")
    .select("slug,title,image_url,image_urls,published");
  for (const row of projects ?? []) {
    const urls = row.image_urls?.length ? row.image_urls : row.image_url ? [row.image_url] : [];
    urls.forEach((url: string, index: number) => {
      records.push({
        kind: "project",
        entity: `project ${row.slug}${row.published ? "" : " [draft]"} #${index + 1}`,
        field: index === 0 ? "image_url" : `image_urls[${index}]`,
        url,
      });
    });
  }

  const { data: blogs } = await supabase.from("blogs").select("slug,title,cover_image_url,published");
  for (const row of blogs ?? []) {
    records.push({
      kind: "blog",
      entity: `blog ${row.slug}${row.published ? "" : " [draft]"}`,
      field: "cover_image_url",
      url: row.cover_image_url ?? "",
    });
  }

  const { data: clients } = await supabase.from("clients").select("slug,name,logo_url,published");
  for (const row of clients ?? []) {
    if (row.logo_url) {
      records.push({
        kind: "clientLogo",
        entity: `client ${row.slug}${row.published ? "" : " [draft]"}`,
        field: "logo_url",
        url: row.logo_url,
      });
    }
  }

  const { data: references } = await supabase
    .from("client_references")
    .select("slug,client_name,image_url,published");
  for (const row of references ?? []) {
    records.push({
      kind: "reference",
      entity: `reference ${row.slug}${row.published ? "" : " [draft]"}`,
      field: "image_url",
      url: row.image_url,
    });
  }

  const uniqueUrls = new Map<string, Awaited<ReturnType<typeof probeUrl>>>();
  for (const record of records) {
    const url = absUrl(record.url);
    if (!url || uniqueUrls.has(url)) continue;
    uniqueUrls.set(url, await probeUrl(url));
  }

  const results = records.map((record) => {
    const url = absUrl(record.url);
    if (!record.url.trim()) return auditRecord(record, { status: 0, bytes: null, contentType: null, cacheControl: null });
    if (!url) return auditRecord(record, { status: 0, bytes: null, contentType: null, cacheControl: null });
    return auditRecord(record, uniqueUrls.get(url) ?? { status: 0, bytes: null, contentType: null, cacheControl: null });
  });

  const broken = results.filter((r) => r.issues.some((i) => i.startsWith("HTTP") || i === "fetch failed"));
  const empty = results.filter((r) => r.issues.includes("empty url"));
  const needsFix = results.filter(
    (r) => r.issues.length > 0 && !r.issues.every((i) => i === "empty url"),
  );

  console.log("\n=== Moon Steel image audit ===\n");
  console.log(`Total image fields: ${results.length}`);
  console.log(`Unique URLs probed: ${uniqueUrls.size}`);
  console.log(`Empty/missing: ${empty.length}`);
  console.log(`Broken: ${broken.length}`);
  console.log(`Need attention: ${needsFix.length}\n`);

  if (broken.length) {
    console.log("--- BROKEN ---");
    for (const r of broken) {
      console.log(`• ${r.entity} (${r.field})`);
      console.log(`  ${r.url}`);
      console.log(`  ${r.issues.join("; ")}\n`);
    }
  }

  if (empty.length) {
    console.log("--- EMPTY ---");
    for (const r of empty) {
      console.log(`• ${r.entity} (${r.field})`);
    }
    console.log();
  }

  const byIssue = new Map<string, AuditResult[]>();
  for (const r of needsFix) {
    for (const issue of r.issues) {
      if (issue === "empty url") continue;
      const list = byIssue.get(issue) ?? [];
      list.push(r);
      byIssue.set(issue, list);
    }
  }

  const sortedIssues = [...byIssue.entries()].sort((a, b) => b[1].length - a[1].length);
  for (const [issue, items] of sortedIssues) {
    console.log(`--- ${issue.toUpperCase()} (${items.length}) ---`);
    for (const r of items.slice(0, 25)) {
      const size = r.bytes !== null ? formatBytes(r.bytes) : "?";
      console.log(`• ${r.entity}: ${size} — ${r.url.slice(0, 100)}${r.url.length > 100 ? "…" : ""}`);
    }
    if (items.length > 25) console.log(`  … and ${items.length - 25} more`);
    console.log();
  }

  console.log("--- OK (sample) ---");
  const ok = results.filter((r) => r.issues.length === 0).slice(0, 8);
  for (const r of ok) {
    console.log(`• ${r.entity}: ${r.bytes !== null ? formatBytes(r.bytes) : "?"}`);
  }
  if (results.filter((r) => r.issues.length === 0).length > 8) {
    console.log(`  … and ${results.filter((r) => r.issues.length === 0).length - 8} more OK`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
