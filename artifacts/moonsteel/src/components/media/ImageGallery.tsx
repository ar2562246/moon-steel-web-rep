"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ImageGalleryProps = {
  images: string[];
  title: string;
};

export function ImageGallery({ images, title }: ImageGalleryProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());

  const visibleImages = images.filter((url) => !failedUrls.has(url));

  const markFailed = useCallback((url: string) => {
    setFailedUrls((current) => {
      if (current.has(url)) return current;
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }, []);

  const goTo = useCallback(
    (index: number) => {
      const scroller = scrollerRef.current;
      if (!scroller || visibleImages.length === 0) return;
      const next = Math.min(visibleImages.length - 1, Math.max(0, index));
      scroller.scrollTo({
        left: next * scroller.clientWidth,
        behavior: "smooth",
      });
      setActiveIndex(next);
    },
    [visibleImages.length]
  );

  const onScroll = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.clientWidth === 0) return;
    const next = Math.round(scroller.scrollLeft / scroller.clientWidth);
    setActiveIndex(Math.min(visibleImages.length - 1, Math.max(0, next)));
  }, [visibleImages.length]);

  useEffect(() => {
    setActiveIndex(0);
    setFailedUrls(new Set());
    const scroller = scrollerRef.current;
    if (scroller) scroller.scrollTo({ left: 0, behavior: "auto" });
  }, [images]);

  useEffect(() => {
    if (activeIndex >= visibleImages.length) {
      setActiveIndex(Math.max(0, visibleImages.length - 1));
    }
  }, [activeIndex, visibleImages.length]);

  useEffect(() => {
    if (visibleImages.length < 2) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(activeIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(activeIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, goTo, visibleImages.length]);

  if (visibleImages.length === 0) return null;

  if (visibleImages.length === 1) {
    return (
      <div className="overflow-hidden bg-muted max-md:-mx-4 md:rounded-2xl">
        <img
          src={visibleImages[0]}
          alt={title}
          loading="eager"
          decoding="async"
          onError={() => markFailed(visibleImages[0])}
          className="aspect-[4/3] w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="space-y-2.5 md:space-y-3">
      <div className="relative max-md:-mx-4">
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain touch-pan-x [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visibleImages.map((image, index) => (
            <div
              key={`${image}-${index}`}
              className="w-full min-w-full shrink-0 snap-start snap-always basis-full"
            >
              <div className="overflow-hidden bg-muted md:rounded-2xl">
                <img
                  src={image}
                  alt={`${title} — photo ${index + 1} of ${visibleImages.length}`}
                  draggable={false}
                  loading={index === 0 ? "eager" : "lazy"}
                  decoding="async"
                  onError={() => markFailed(image)}
                  className="pointer-events-none aspect-[4/3] w-full object-contain select-none"
                />
              </div>
            </div>
          ))}
        </div>
        {/* Arrows are desktop-only; mobile uses swipe + dots/thumbs */}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 rounded-full border-border bg-background/90 shadow-sm backdrop-blur-sm md:inline-flex"
          onClick={() => goTo(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label="Previous photo"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 rounded-full border-border bg-background/90 shadow-sm backdrop-blur-sm md:inline-flex"
          onClick={() => goTo(activeIndex + 1)}
          disabled={activeIndex === visibleImages.length - 1}
          aria-label="Next photo"
        >
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex items-center justify-center gap-1 md:hidden" role="tablist" aria-label="Photo position">
        {visibleImages.map((_, index) => (
          <button
            key={`dot-${index}`}
            type="button"
            onClick={() => goTo(index)}
            className="flex h-11 w-11 items-center justify-center"
            aria-label={`Go to photo ${index + 1}`}
            aria-current={activeIndex === index ? true : undefined}
          >
            <span
              className={cn(
                "h-1.5 rounded-full transition-all",
                activeIndex === index ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/35"
              )}
            />
          </button>
        ))}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:px-0">
        {visibleImages.map((image, index) => (
          <button
            key={`thumb-${image}-${index}`}
            type="button"
            onClick={() => goTo(index)}
            className={cn(
              "h-14 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors sm:h-16 sm:w-24",
              activeIndex === index ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"
            )}
            aria-label={`View photo ${index + 1}`}
            aria-current={activeIndex === index ? true : undefined}
          >
            <img src={image} alt="" loading="lazy" decoding="async" onError={() => markFailed(image)} className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
