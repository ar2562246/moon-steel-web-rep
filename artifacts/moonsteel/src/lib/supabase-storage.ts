/** One year — repeat views hit browser + Supabase CDN cache (cached egress). */
export const SUPABASE_STORAGE_CACHE_CONTROL = "31536000";

const OBJECT_PUBLIC_MARKER = "/storage/v1/object/public/";
const RENDER_PUBLIC_MARKER = "/storage/v1/render/image/public/";

export type SupabaseImageTransform = {
  width?: number;
  height?: number;
  quality?: number;
  resize?: "cover" | "contain" | "fill";
};

export function getSupabaseStorageUploadOptions(contentType: string) {
  return {
    upsert: false as const,
    contentType,
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
  };
}

export function supabaseImageTransformsEnabled() {
  return process.env.NEXT_PUBLIC_SUPABASE_IMAGE_TRANSFORMS === "true";
}

export function isSupabaseStorageUrl(url: string) {
  return url.includes(OBJECT_PUBLIC_MARKER) || url.includes(RENDER_PUBLIC_MARKER);
}

/** Optional resize/WebP via Supabase render API (Pro+). No-op on free tier. */
export function getSupabaseImageUrl(url: string, transform?: SupabaseImageTransform): string {
  if (!url || !transform) return url;
  if (!transform.width && !transform.height && transform.quality === undefined) return url;
  if (!supabaseImageTransformsEnabled()) return url;

  let renderUrl = url;
  if (url.includes(OBJECT_PUBLIC_MARKER)) {
    renderUrl = url.replace(OBJECT_PUBLIC_MARKER, RENDER_PUBLIC_MARKER);
  } else if (!url.includes(RENDER_PUBLIC_MARKER)) {
    return url;
  }

  const [base, existingQuery = ""] = renderUrl.split("?", 2);
  const params = new URLSearchParams(existingQuery);
  if (transform.width) params.set("width", String(transform.width));
  if (transform.height) params.set("height", String(transform.height));
  if (transform.quality !== undefined) params.set("quality", String(transform.quality));
  if (transform.resize) params.set("resize", transform.resize);

  const query = params.toString();
  return query ? `${base}?${query}` : base;
}
