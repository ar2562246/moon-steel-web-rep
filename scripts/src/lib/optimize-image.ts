import sharp from "sharp";

export type ImageProfile = {
  name: string;
  maxWidth: number;
  maxHeight: number;
  ratio?: number;
  jpegQuality: number;
  targetMaxBytes: number;
  markerSuffix?: string;
};

export const IMAGE_PROFILES = {
  product: {
    name: "web-43",
    maxWidth: 1200,
    maxHeight: 900,
    ratio: 4 / 3,
    jpegQuality: 85,
    targetMaxBytes: 400_000,
    markerSuffix: "web43",
  },
  hero: {
    name: "web-hero",
    maxWidth: 1600,
    maxHeight: 900,
    ratio: 16 / 9,
    jpegQuality: 85,
    targetMaxBytes: 450_000,
    markerSuffix: "web-hero",
  },
  project: {
    name: "web-43",
    maxWidth: 1200,
    maxHeight: 900,
    ratio: 4 / 3,
    jpegQuality: 85,
    targetMaxBytes: 400_000,
    markerSuffix: "web43",
  },
  reference: {
    name: "web-ref",
    maxWidth: 2000,
    maxHeight: 2800,
    jpegQuality: 82,
    targetMaxBytes: 600_000,
    markerSuffix: "web-ref",
  },
} as const satisfies Record<string, ImageProfile>;

const RATIO_TOLERANCE = 0.02;

export type OptimizeImageResult = {
  buffer: Buffer;
  width: number;
  height: number;
  previousWidth: number;
  previousHeight: number;
  skipped: boolean;
  reason?: string;
  contentType: string;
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

export function meetsProfileDimensions(
  width: number,
  height: number,
  profile: ImageProfile,
  bytes: number,
) {
  if (width <= 0 || height <= 0) return false;
  if (bytes > profile.targetMaxBytes) return false;
  if (width > profile.maxWidth || height > profile.maxHeight) return false;
  if (profile.ratio !== undefined) {
    const current = width / height;
    if (Math.abs(current - profile.ratio) > RATIO_TOLERANCE) return false;
  }
  return true;
}

export function shouldOptimizeImage(
  url: string,
  bytes: number,
  profile: ImageProfile,
  metadata: { width: number; height: number; format?: string },
  options?: { force?: boolean; allowLocalPaths?: boolean; bytesOnly?: boolean },
) {
  if (options?.force) return true;

  const isRemote = url.startsWith("http");
  const isLocal = url.startsWith("/");
  if (!isRemote && !(isLocal && options?.allowLocalPaths)) return false;

  if (
    profile.markerSuffix &&
    url.includes(`-${profile.markerSuffix}`) &&
    meetsProfileDimensions(metadata.width, metadata.height, profile, bytes)
  ) {
    return false;
  }

  if (options?.bytesOnly) {
    return bytes > profile.targetMaxBytes;
  }

  if (meetsProfileDimensions(metadata.width, metadata.height, profile, bytes)) {
    return false;
  }

  if (bytes <= profile.targetMaxBytes && metadata.width <= profile.maxWidth && metadata.height <= profile.maxHeight) {
    if (profile.ratio === undefined) return false;
    const current = metadata.width / metadata.height;
    if (Math.abs(current - profile.ratio) <= RATIO_TOLERANCE) return false;
  }

  return bytes > profile.targetMaxBytes || metadata.width > profile.maxWidth || metadata.height > profile.maxHeight;
}

export async function optimizeBufferWithProfile(
  input: Buffer,
  profile: ImageProfile,
  options?: {
    force?: boolean;
    url?: string;
    currentBytes?: number;
    allowLocalPaths?: boolean;
    bytesOnly?: boolean;
  },
): Promise<OptimizeImageResult> {
  const image = sharp(input, { failOn: "none" });
  const metadata = await image.metadata();
  const previousWidth = metadata.width ?? 0;
  const previousHeight = metadata.height ?? 0;
  const format = metadata.format;

  if (!previousWidth || !previousHeight) {
    throw new Error("Could not read image dimensions.");
  }

  if (format && !["jpeg", "jpg", "png", "webp", "gif", "tiff", "avif"].includes(format)) {
    return {
      buffer: input,
      width: previousWidth,
      height: previousHeight,
      previousWidth,
      previousHeight,
      skipped: true,
      reason: `unsupported format (${format})`,
      contentType: metadata.format === "png" ? "image/png" : "application/octet-stream",
    };
  }

  const currentBytes = options?.currentBytes ?? input.byteLength;
  if (
    options?.url !== undefined &&
    !shouldOptimizeImage(
      options.url,
      currentBytes,
      profile,
      { width: previousWidth, height: previousHeight, format },
      { force: options.force, allowLocalPaths: options.allowLocalPaths, bytesOnly: options.bytesOnly },
    )
  ) {
    return {
      buffer: input,
      width: previousWidth,
      height: previousHeight,
      previousWidth,
      previousHeight,
      skipped: true,
      reason: "already within target profile",
      contentType: format === "png" ? "image/png" : "image/jpeg",
    };
  }

  let pipeline = sharp(input);
  let workingWidth = previousWidth;
  let workingHeight = previousHeight;

  if (profile.ratio !== undefined) {
    const crop = cropRegion(previousWidth, previousHeight, profile.ratio);
    if (crop.left !== 0 || crop.top !== 0 || crop.width !== previousWidth || crop.height !== previousHeight) {
      pipeline = pipeline.extract(crop);
      workingWidth = crop.width;
      workingHeight = crop.height;
    }
  }

  const fitted = fitWithinMax(workingWidth, workingHeight, profile.maxWidth, profile.maxHeight);
  if (fitted.width !== workingWidth || fitted.height !== workingHeight) {
    pipeline = pipeline.resize(fitted.width, fitted.height, { fit: "fill" });
  }

  const buffer = await pipeline
    .jpeg({ quality: profile.jpegQuality, mozjpeg: true })
    .toBuffer();

  return {
    buffer,
    width: fitted.width,
    height: fitted.height,
    previousWidth,
    previousHeight,
    skipped: false,
    contentType: "image/jpeg",
  };
}
