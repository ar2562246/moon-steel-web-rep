/**
 * Batch re-optimize catalog product images in Supabase Storage.
 *
 * Usage (from repo root):
 *   corepack pnpm --filter @workspace/scripts run optimize:catalog-images
 *   corepack pnpm --filter @workspace/scripts run optimize:catalog-images -- --dry-run
 *   corepack pnpm --filter @workspace/scripts run optimize:catalog-images -- --slug=hand-wash-sink
 *   corepack pnpm --filter @workspace/scripts run optimize:catalog-images -- --force
 *
 * Requires in `.env.local`:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import {
  optimizeBufferToWeb43IfNeeded,
  shouldOptimizeCatalogImage,
} from "./lib/optimize-web43.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

config({ path: path.join(repoRoot, ".env.local") });
config({ path: path.join(repoRoot, "artifacts/moonsteel/.env.local"), override: false });

const BUCKET = "catalog-product-images";
const STORAGE_MARKER = `/storage/v1/object/public/${BUCKET}/`;
const CACHE_CONTROL = "31536000";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const slugFilter = args.find((arg) => arg.startsWith("--slug="))?.split("=")[1];

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type CatalogRow = {
  id: string;
  slug: string;
  name: string;
  image_url: string;
  image_urls: string[] | null;
};

function storagePathFromUrl(url: string): string | null {
  const idx = url.indexOf(STORAGE_MARKER);
  if (idx === -1) return null;
  return url.slice(idx + STORAGE_MARKER.length);
}

function formatBytes(bytes: number) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1000) return `${Math.round(bytes / 1000)} KB`;
  return `${bytes} B`;
}

async function downloadUrl(url: string) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  return buffer;
}

async function main() {
  console.log(`\n=== Optimize catalog product images${dryRun ? " (dry run)" : ""} ===\n`);
  if (force) console.log("Force mode: re-optimize all Supabase catalog images.\n");
  if (slugFilter) console.log(`Filter slug: ${slugFilter}\n`);

  const { data: products, error } = await supabase
    .from("catalog_products")
    .select("id,slug,name,image_url,image_urls")
    .order("slug");

  if (error) throw error;

  const rows = (products ?? []) as CatalogRow[];
  const filtered = slugFilter ? rows.filter((row) => row.slug === slugFilter) : rows;

  if (filtered.length === 0) {
    console.error(slugFilter ? `No product found for slug: ${slugFilter}` : "No catalog products found.");
    process.exit(1);
  }

  let productsUpdated = 0;
  let imagesOptimized = 0;
  let imagesSkipped = 0;
  let imagesFailed = 0;
  let bytesBefore = 0;
  let bytesAfter = 0;

  for (const product of filtered) {
    const urls = product.image_urls?.length
      ? product.image_urls
      : product.image_url
        ? [product.image_url]
        : [];

    if (urls.length === 0) {
      console.log(`• ${product.slug}: no images`);
      continue;
    }

    const nextUrls: string[] = [];
    const pathsToRemove: string[] = [];
    let productChanged = false;

    for (let index = 0; index < urls.length; index++) {
      const url = urls[index];
      const storagePath = storagePathFromUrl(url);

      if (!storagePath) {
        nextUrls.push(url);
        console.log(`  ↷ ${product.slug} #${index + 1}: external/local URL kept`);
        continue;
      }

      try {
        const original = await downloadUrl(url);
        bytesBefore += original.byteLength;

        if (!force && !shouldOptimizeCatalogImage(url, original.byteLength)) {
          nextUrls.push(url);
          imagesSkipped++;
          bytesAfter += original.byteLength;
          console.log(
            `  ✓ ${product.slug} #${index + 1}: skip (${formatBytes(original.byteLength)}, already web-43)`,
          );
          continue;
        }

        const optimized = await optimizeBufferToWeb43IfNeeded(original, {
          force,
          currentBytes: original.byteLength,
          url,
        });

        if (optimized.skipped) {
          nextUrls.push(url);
          imagesSkipped++;
          bytesAfter += original.byteLength;
          console.log(`  ✓ ${product.slug} #${index + 1}: skip (${optimized.reason})`);
          continue;
        }

        bytesAfter += optimized.buffer.byteLength;

        const filePath = `${product.slug}/${randomUUID()}-${index + 1}-web43.jpg`;

        if (dryRun) {
          nextUrls.push(`[dry-run] ${filePath}`);
          productChanged = true;
          imagesOptimized++;
          console.log(
            `  → ${product.slug} #${index + 1}: ${formatBytes(original.byteLength)} → ${formatBytes(optimized.buffer.byteLength)} (${optimized.previousWidth}x${optimized.previousHeight} → ${optimized.width}x${optimized.height})`,
          );
          continue;
        }

        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(filePath, optimized.buffer, {
          contentType: "image/jpeg",
          cacheControl: CACHE_CONTROL,
          upsert: false,
        });

        if (uploadError) throw uploadError;

        const { data: publicData } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
        nextUrls.push(publicData.publicUrl);
        pathsToRemove.push(storagePath);
        productChanged = true;
        imagesOptimized++;

        console.log(
          `  ✓ ${product.slug} #${index + 1}: ${formatBytes(original.byteLength)} → ${formatBytes(optimized.buffer.byteLength)}`,
        );
      } catch (err) {
        imagesFailed++;
        nextUrls.push(url);
        const message = err instanceof Error ? err.message : "unknown error";
        console.error(`  ✗ ${product.slug} #${index + 1}: ${message}`);
      }
    }

    if (!productChanged || dryRun) continue;

    const cover = nextUrls[0] ?? "";
    const { error: updateError } = await supabase
      .from("catalog_products")
      .update({
        image_url: cover,
        image_urls: nextUrls,
        updated_at: new Date().toISOString(),
      })
      .eq("id", product.id);

    if (updateError) {
      console.error(`  ✗ ${product.slug}: database update failed — ${updateError.message}`);
      continue;
    }

    productsUpdated++;

    if (pathsToRemove.length > 0) {
      const { error: removeError } = await supabase.storage.from(BUCKET).remove(pathsToRemove);
      if (removeError) {
        console.warn(`  ! ${product.slug}: could not remove old files — ${removeError.message}`);
      }
    }
  }

  console.log("\n=== Summary ===");
  console.log(`Products scanned: ${filtered.length}`);
  console.log(`Products updated: ${productsUpdated}`);
  console.log(`Images optimized: ${imagesOptimized}`);
  console.log(`Images skipped: ${imagesSkipped}`);
  console.log(`Images failed: ${imagesFailed}`);
  console.log(`Bytes before: ${formatBytes(bytesBefore)}`);
  console.log(`Bytes after:  ${formatBytes(bytesAfter)}`);
  if (bytesBefore > 0) {
    const saved = bytesBefore - bytesAfter;
    console.log(`Estimated savings: ${formatBytes(Math.max(0, saved))}`);
  }
  if (dryRun) {
    console.log("\nDry run only — re-run without --dry-run to apply changes.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
