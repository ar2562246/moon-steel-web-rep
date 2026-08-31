"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Layers } from "lucide-react";
import { getSupabaseImageUrl } from "@/lib/supabase-storage";
import { cn } from "@/lib/utils";

type CategoryCardImageProps = {
  name: string;
  imageUrl: string;
  imageUrls?: string[];
  className?: string;
  sizes?: string;
};

export function CategoryCardImage({
  name,
  imageUrl,
  imageUrls,
  className,
  sizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw",
}: CategoryCardImageProps) {
  const candidates = useMemo(() => {
    const ordered = imageUrls?.length ? imageUrls : imageUrl ? [imageUrl] : [];
    return [...new Set(ordered.filter(Boolean))];
  }, [imageUrl, imageUrls]);

  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setFailedUrls(new Set());
  }, [candidates]);

  const activeUrl = candidates.find((url) => !failedUrls.has(url));

  const markFailed = useCallback((url: string) => {
    setFailedUrls((current) => {
      if (current.has(url)) return current;
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }, []);

  if (!activeUrl) {
    const initial = name.trim().charAt(0).toUpperCase() || "?";

    return (
      <div
        className={cn(
          "flex h-full w-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground",
          className,
        )}
        aria-hidden
      >
        <Layers className="h-8 w-8 opacity-40" />
        <span className="text-lg font-display font-semibold opacity-60">{initial}</span>
      </div>
    );
  }

  const displaySrc = getSupabaseImageUrl(activeUrl, {
    width: 480,
    quality: 75,
    resize: "contain",
  });

  return (
    <img
      key={activeUrl}
      src={displaySrc}
      alt={name}
      sizes={sizes}
      className={cn(
        "h-full w-full object-contain p-3 transition-transform duration-500 md:group-hover:scale-[1.03]",
        className,
      )}
      loading="lazy"
      decoding="async"
      onError={() => markFailed(activeUrl)}
    />
  );
}
