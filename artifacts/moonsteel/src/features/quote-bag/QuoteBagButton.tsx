"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { QuoteBagItemRow } from "@/features/quote-bag/QuoteBagItemRow";
import { useQuoteBag } from "@/features/quote-bag/QuoteBagProvider";

/** Floating quote bag: shows once something is added; opens a drawer with the list. */
export function QuoteBagButton() {
  const { items, count, drawerOpen, setDrawerOpen } = useQuoteBag();
  const pathname = usePathname();
  const hidden = pathname?.startsWith("/admin") || pathname === "/quote";
  const close = () => setDrawerOpen(false);

  return (
    <>
      {items.length > 0 && !hidden ? (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="fixed bottom-24 right-6 z-50 flex h-14 items-center gap-2 rounded-full bg-primary px-5 text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 md:transition-transform md:hover:scale-105"
          aria-label={`Quote list, ${count} items`}
        >
          <ClipboardList className="h-5 w-5" />
          <span className="text-sm font-semibold">Quote</span>
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-background px-1.5 text-xs font-bold text-foreground">{count}</span>
        </button>
      ) : null}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Your quote list</SheetTitle>
            <SheetDescription>Add everything you need, then send one request. We reply with a quote by email.</SheetDescription>
          </SheetHeader>
          {items.length === 0 ? (
            <p className="py-8 text-sm text-muted-foreground">Nothing added yet. Open a product and choose Add to quote.</p>
          ) : (
            <ul className="-mx-1 flex-1 divide-y divide-border overflow-y-auto px-1">
              {items.map((item) => (
                <QuoteBagItemRow key={item.id} item={item} compact onNavigate={close} />
              ))}
            </ul>
          )}
          <div className="space-y-2 border-t border-border pt-4">
            {items.length > 0 ? (
              <Button asChild className="w-full">
                <Link href="/quote" onClick={close}>
                  Request quote ({count})
                </Link>
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="w-full" onClick={close} asChild={items.length === 0}>
              {items.length === 0 ? (
                <Link href="/products" onClick={close}>
                  Browse products
                </Link>
              ) : (
                <span>Continue browsing</span>
              )}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
