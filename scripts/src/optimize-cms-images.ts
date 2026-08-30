/**
 * Optimize remaining CMS images conservatively (projects, hero, client references).
 * Skips images already within target size/dimensions to avoid over-processing.
 *
 * Usage:
 *   corepack pnpm --filter @workspace/scripts run optimize:cms-images
 *   corepack pnpm --filter @workspace/scripts run optimize:cms-images -- --dry-run
 *   corepack pnpm --filter @workspace/scripts run optimize:cms-images -- --only=projects
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { IMAGE_PROFILES, optimizeBufferWithProfile } from "./lib/optimize-image.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

config({ path: path.join(repoRoot, ".env.local") });
config({ path: path.join(repoRoot, "artifacts/moonsteel/.env.local"), override: false });

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://moonsteelfab.com").replace(/\/$/, "");
const PUBLIC_ASSET_BASE = SITE_URL.includes("localhost")
  ? "https://moonsteelfab.com"
  : SITE_URL;
const CACHE_CONTROL = "31536000";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const only = args.find((arg) => arg.startsWith("--only="))?.split("=")[1] ?? "all";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function formatBytes(bytes: number) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1000) return `${Math.round(bytes / 1000)} KB`;
  return `${bytes} B`;
}

function absUrl(url: string) {
  if (url.startsWith("http")) return url;
  if (url.startsWith("/")) return `${PUBLIC_ASSET_BASE}${url}`;
  return null;
}

function storagePathFromUrl(url: string, bucket: string) {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}

async function download(url: string) {
  const resolved = absUrl(url);
  if (!resolved) throw new Error("invalid url");
  const response = await fetch(resolved);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function uploadOptimized(
  bucket: string,
  filePath: string,
  buffer: Buffer,
  contentType: string,
) {
  const { error } = await supabase.storage.from(bucket).upload(filePath, buffer, {
    contentType,
    cacheControl: CACHE_CONTROL,
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return data.publicUrl;
}

async function optimizeProjects() {
  const bucket = "project-images";
  const profile = IMAGE_PROFILES.project;
  const { data: projects, error } = await supabase
    .from("projects")
    .select("id,slug,image_url,image_urls")
    .order("slug");
  if (error) throw error;

  let updated = 0;
  let optimized = 0;
  let skipped = 0;

  for (const project of projects ?? []) {
    const urls = project.image_urls?.length
      ? project.image_urls
      : project.image_url
        ? [project.image_url]
        : [];
    const nextUrls: string[] = [];
    const removePaths: string[] = [];
    let changed = false;

    for (let index = 0; index < urls.length; index++) {
      const url = urls[index];
      const isLocal = url.startsWith("/");

      try {
        const original = await download(url);
        const meta = await sharp(original).metadata();
        const width = meta.width ?? 0;
        const height = meta.height ?? 0;

        const result = await optimizeBufferWithProfile(original, profile, {
          force,
          url,
          currentBytes: original.byteLength,
          allowLocalPaths: true,
        });

        if (result.skipped) {
          nextUrls.push(url);
          skipped++;
          console.log(`  ✓ project ${project.slug} #${index + 1}: skip (${result.reason})`);
          continue;
        }

        optimized++;
        const filePath = `${project.slug}/${randomUUID()}-${index + 1}-web43.jpg`;

        if (dryRun) {
          console.log(
            `  → project ${project.slug} #${index + 1}: ${formatBytes(original.byteLength)} → ${formatBytes(result.buffer.byteLength)} (${width}x${height} → ${result.width}x${result.height})`,
          );
          nextUrls.push(`[dry-run] ${filePath}`);
          changed = true;
          continue;
        }

        const publicUrl = await uploadOptimized(bucket, filePath, result.buffer, result.contentType);
        nextUrls.push(publicUrl);
        changed = true;

        const oldPath = storagePathFromUrl(url, bucket);
        if (oldPath) removePaths.push(oldPath);

        console.log(
          `  ✓ project ${project.slug} #${index + 1}: ${formatBytes(original.byteLength)} → ${formatBytes(result.buffer.byteLength)}`,
        );
      } catch (err) {
        nextUrls.push(url);
        console.error(
          `  ✗ project ${project.slug} #${index + 1}: ${err instanceof Error ? err.message : "failed"}${isLocal ? " (local path)" : ""}`,
        );
      }
    }

    if (!changed || dryRun) continue;

    await supabase
      .from("projects")
      .update({
        image_url: nextUrls[0] ?? "",
        image_urls: nextUrls,
        updated_at: new Date().toISOString(),
      })
      .eq("id", project.id);

    if (removePaths.length) await supabase.storage.from(bucket).remove(removePaths);
    updated++;
  }

  console.log(`Projects — updated: ${updated}, optimized images: ${optimized}, skipped: ${skipped}`);
}

async function optimizeHeroImages() {
  const bucket = "hero-images";
  const profile = IMAGE_PROFILES.hero;
  const { data: rows, error } = await supabase
    .from("hero_images")
    .select("id,slot,label,image_url")
    .order("slot");
  if (error) throw error;

  let updated = 0;
  let optimized = 0;
  let skipped = 0;

  for (const row of rows ?? []) {
    try {
      const original = await download(row.image_url);
      const meta = await sharp(original).metadata();

      const result = await optimizeBufferWithProfile(original, profile, {
        force,
        url: row.image_url,
        currentBytes: original.byteLength,
      });

      if (result.skipped) {
        skipped++;
        console.log(`  ✓ hero slot ${row.slot}: skip (${result.reason}, ${formatBytes(original.byteLength)})`);
        continue;
      }

      optimized++;
      const filePath = `${row.slot}/${randomUUID()}-web-hero.jpg`;

      if (dryRun) {
        console.log(
          `  → hero slot ${row.slot}: ${formatBytes(original.byteLength)} → ${formatBytes(result.buffer.byteLength)} (${meta.width}x${meta.height} → ${result.width}x${result.height})`,
        );
        continue;
      }

      const publicUrl = await uploadOptimized(bucket, filePath, result.buffer, result.contentType);
      await supabase
        .from("hero_images")
        .update({ image_url: publicUrl })
        .eq("id", row.id);

      const oldPath = storagePathFromUrl(row.image_url, bucket);
      if (oldPath) await supabase.storage.from(bucket).remove([oldPath]);

      updated++;
      console.log(
        `  ✓ hero slot ${row.slot}: ${formatBytes(original.byteLength)} → ${formatBytes(result.buffer.byteLength)}`,
      );
    } catch (err) {
      console.error(`  ✗ hero slot ${row.slot}: ${err instanceof Error ? err.message : "failed"}`);
    }
  }

  console.log(`Hero — updated: ${updated}, optimized: ${optimized}, skipped: ${skipped}`);
}

async function optimizeClientReferences() {
  const bucket = "client-references";
  const profile = IMAGE_PROFILES.reference;
  const { data: rows, error } = await supabase
    .from("client_references")
    .select("id,slug,image_url")
    .order("slug");
  if (error) throw error;

  let updated = 0;
  let optimized = 0;
  let skipped = 0;

  for (const row of rows ?? []) {
    try {
      const original = await download(row.image_url);
      const meta = await sharp(original).metadata();

      const result = await optimizeBufferWithProfile(original, profile, {
        force,
        url: row.image_url,
        currentBytes: original.byteLength,
        bytesOnly: true,
      });

      if (result.skipped) {
        skipped++;
        console.log(`  ✓ reference ${row.slug}: skip (${result.reason}, ${formatBytes(original.byteLength)})`);
        continue;
      }

      optimized++;
      const filePath = `${row.slug}/${randomUUID()}-web-ref.jpg`;

      if (dryRun) {
        console.log(
          `  → reference ${row.slug}: ${formatBytes(original.byteLength)} → ${formatBytes(result.buffer.byteLength)} (${meta.width}x${meta.height} → ${result.width}x${result.height})`,
        );
        continue;
      }

      const publicUrl = await uploadOptimized(bucket, filePath, result.buffer, result.contentType);
      await supabase
        .from("client_references")
        .update({ image_url: publicUrl, updated_at: new Date().toISOString() })
        .eq("id", row.id);

      const oldPath = storagePathFromUrl(row.image_url, bucket);
      if (oldPath) await supabase.storage.from(bucket).remove([oldPath]);

      updated++;
      console.log(
        `  ✓ reference ${row.slug}: ${formatBytes(original.byteLength)} → ${formatBytes(result.buffer.byteLength)}`,
      );
    } catch (err) {
      console.error(`  ✗ reference ${row.slug}: ${err instanceof Error ? err.message : "failed"}`);
    }
  }

  console.log(`References — updated: ${updated}, optimized: ${optimized}, skipped: ${skipped}`);
}

async function main() {
  console.log(`\n=== Optimize CMS images (conservative)${dryRun ? " [dry run]" : ""} ===\n`);
  if (force) console.log("Force mode enabled — will re-process even if within profile.\n");

  if (only === "all" || only === "projects") {
    console.log("— Projects —");
    await optimizeProjects();
  }
  if (only === "all" || only === "hero") {
    console.log("\n— Hero —");
    await optimizeHeroImages();
  }
  if (only === "all" || only === "references") {
    console.log("\n— Client references —");
    await optimizeClientReferences();
  }

  if (!["all", "projects", "hero", "references"].includes(only)) {
    console.error(`Unknown --only value: ${only}`);
    process.exit(1);
  }

  if (dryRun) console.log("\nDry run only — re-run without --dry-run to apply.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
