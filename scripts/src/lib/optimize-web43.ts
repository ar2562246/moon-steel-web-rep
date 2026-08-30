import sharp from "sharp";

export const WEB_43_MAX_WIDTH = 1200;
export const WEB_43_MAX_HEIGHT = 900;
export const WEB_43_RATIO = 4 / 3;
export const WEB_43_JPEG_QUALITY = 85;
export const WEB_43_TARGET_MAX_BYTES = 400_000;

const RATIO_TOLERANCE = 0.02;

export type OptimizeWeb43Result = {
  buffer: Buffer;
  width: number;
  height: number;
  previousWidth: number;
  previousHeight: number;
  skipped: boolean;
  reason?: string;
};

function cropRegion(width: number, height: number, ratio: number) {
  const current = width / height;
  if (Math.abs(current - ratio) <= RATIO_TOLERANCE) {
    return { left: 0, top: 0, width, height };
  }

  if (current > ratio) {
    const cropWidth = Math.round(height * ratio);
    return { left: Math.round((width - cropWidth) / 2), top: 0, width: cropWidth, height };
  }

  const cropHeight = Math.round(width / ratio);
  return { left: 0, top: Math.round((height - cropHeight) / 2), width, height: cropHeight };
}

function fitWithinMax(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function web43OutputName(sourceName: string, slug: string, index: number) {
  const base = sourceName.replace(/\.[^.]+$/, "") || slug;
  const safe = base.toLowerCase().replace(/[^a-z0-9._-]/g, "-");
  return `${slug}/${safe}-${index + 1}-web43.jpg`;
}

export function shouldOptimizeCatalogImage(
  url: string,
  bytes: number,
  options?: { force?: boolean },
) {
  if (options?.force) return true;
  if (!url.includes("supabase.co/storage/")) return false;
  if (!url.includes("-web43")) return true;
  return bytes > WEB_43_TARGET_MAX_BYTES;
}

export async function optimizeBufferToWeb43(input: Buffer): Promise<OptimizeWeb43Result> {
  const image = sharp(input, { failOn: "none" });
  const metadata = await image.metadata();
  const previousWidth = metadata.width ?? 0;
  const previousHeight = metadata.height ?? 0;

  if (!previousWidth || !previousHeight) {
    throw new Error("Could not read image dimensions.");
  }

  const crop = cropRegion(previousWidth, previousHeight, WEB_43_RATIO);
  const fitted = fitWithinMax(crop.width, crop.height, WEB_43_MAX_WIDTH, WEB_43_MAX_HEIGHT);

  const buffer = await sharp(input)
    .extract(crop)
    .resize(fitted.width, fitted.height, { fit: "fill" })
    .jpeg({ quality: WEB_43_JPEG_QUALITY, mozjpeg: true })
    .toBuffer();

  return {
    buffer,
    width: fitted.width,
    height: fitted.height,
    previousWidth,
    previousHeight,
    skipped: false,
  };
}

export async function optimizeBufferToWeb43IfNeeded(
  input: Buffer,
  options?: { force?: boolean; currentBytes?: number; url?: string },
): Promise<OptimizeWeb43Result> {
  if (
    options?.url &&
    options.currentBytes !== undefined &&
    !shouldOptimizeCatalogImage(options.url, options.currentBytes, options)
  ) {
    const metadata = await sharp(input).metadata();
    return {
      buffer: input,
      width: metadata.width ?? 0,
      height: metadata.height ?? 0,
      previousWidth: metadata.width ?? 0,
      previousHeight: metadata.height ?? 0,
      skipped: true,
      reason: "already within web-43 standard",
    };
  }

  return optimizeBufferToWeb43(input);
}
