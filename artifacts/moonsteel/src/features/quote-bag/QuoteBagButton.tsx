"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { UnitSwitcher } from "@/features/quote-bag/UnitSwitcher";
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
        <Button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="fixed bottom-24 right-6 z-50 h-12 px-4"
          aria-label={`Quote list, ${count} items`}
        >
          <ClipboardList className="h-5 w-5" />
          <span className="text-sm font-semibold">Quote</span>
          <span className="flex h-6 min-w-6 items-center justify-center rounded bg-background px-1.5 text-xs font-bold text-foreground">{count}</span>
        </Button>
      ) : null}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="right" className="tesla-theme flex w-full flex-col sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Your quote list</SheetTitle>
            <SheetDescription>Add everything you need, then send one request. We reply with a quote by email.</SheetDescription>
            {items.length ? <UnitSwitcher className="mt-2 self-start" /> : null}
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
