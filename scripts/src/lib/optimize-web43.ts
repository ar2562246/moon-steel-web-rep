import {
  IMAGE_PROFILES,
  optimizeBufferWithProfile,
  shouldOptimizeImage,
} from "./optimize-image.js";

export const WEB_43_MAX_WIDTH = IMAGE_PROFILES.product.maxWidth;
export const WEB_43_MAX_HEIGHT = IMAGE_PROFILES.product.maxHeight;
export const WEB_43_RATIO = IMAGE_PROFILES.product.ratio!;
export const WEB_43_JPEG_QUALITY = IMAGE_PROFILES.product.jpegQuality;
export const WEB_43_TARGET_MAX_BYTES = IMAGE_PROFILES.product.targetMaxBytes;

export type OptimizeWeb43Result = {
  buffer: Buffer;
  width: number;
  height: number;
  previousWidth: number;
  previousHeight: number;
  skipped: boolean;
  reason?: string;
};

export function shouldOptimizeCatalogImage(
  url: string,
  bytes: number,
  metadata: { width: number; height: number },
  options?: { force?: boolean },
) {
  return shouldOptimizeImage(url, bytes, IMAGE_PROFILES.product, metadata, options);
}

export async function optimizeBufferToWeb43IfNeeded(
  input: Buffer,
  options?: { force?: boolean; currentBytes?: number; url?: string; allowLocalPaths?: boolean },
): Promise<OptimizeWeb43Result> {
  const result = await optimizeBufferWithProfile(input, IMAGE_PROFILES.product, options);
  return {
    buffer: result.buffer,
    width: result.width,
    height: result.height,
    previousWidth: result.previousWidth,
    previousHeight: result.previousHeight,
    skipped: result.skipped,
    reason: result.reason,
  };
}

export async function optimizeBufferToWeb43(input: Buffer): Promise<OptimizeWeb43Result> {
  return optimizeBufferToWeb43IfNeeded(input, { force: true });
}
