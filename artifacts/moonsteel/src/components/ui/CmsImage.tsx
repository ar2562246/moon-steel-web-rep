import Image, { type ImageProps } from "next/image";
import { getSupabaseImageUrl } from "@/lib/supabase-storage";
import { cn } from "@/lib/utils";

type CmsImageProps = Omit<ImageProps, "alt" | "src"> & {
  alt: string;
  src: string;
  /** Request a smaller Supabase render URL when transforms are enabled (Pro+). */
  displayWidth?: number;
  displayQuality?: number;
  className?: string;
};

export function CmsImage({
  alt,
  className,
  decoding = "async",
  src,
  displayWidth,
  displayQuality = 75,
  ...props
}: CmsImageProps) {
  const resolvedSrc = getSupabaseImageUrl(
    src,
    displayWidth
      ? { width: displayWidth, quality: displayQuality, resize: "cover" }
      : undefined,
  );

  return (
    <Image alt={alt} src={resolvedSrc} decoding={decoding} className={cn(className)} {...props} />
  );
}
