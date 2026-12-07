"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { MAX_BAG_ITEMS, parseStoredBag, STORAGE_KEY, type QuoteBagItem } from "@/features/quote-bag/types";

type QuoteBag = {
  items: QuoteBagItem[];
  count: number;
  /** Adds a product; returns false when the bag is full. */
  add: (item: Omit<QuoteBagItem, "id">) => boolean;
  update: (id: string, patch: Partial<Omit<QuoteBagItem, "id">>) => void;
  remove: (id: string) => void;
  clear: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
};

const Ctx = createContext<QuoteBag | null>(null);

export function QuoteBagProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<QuoteBagItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setItems(parseStoredBag(window.localStorage.getItem(STORAGE_KEY)));
    setLoaded(true);
    // Keep tabs in step.
    const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && setItems(parseStoredBag(e.newValue));
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (loaded) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, loaded]);

  const add = useCallback((item: Omit<QuoteBagItem, "id">) => {
    let ok = true;
    setItems((prev) => {
      if (prev.length >= MAX_BAG_ITEMS) {
        ok = false;
        return prev;
      }
      return [...prev, { ...item, id: crypto.randomUUID() }];
    });
    return ok;
  }, []);
  const update = useCallback((id: string, patch: Partial<Omit<QuoteBagItem, "id">>) => setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x))), []);
  const remove = useCallback((id: string) => setItems((prev) => prev.filter((x) => x.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({ items, count: items.reduce((n, x) => n + x.quantity, 0), add, update, remove, clear, drawerOpen, setDrawerOpen }),
    [items, add, update, remove, clear, drawerOpen]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useQuoteBag(): QuoteBag {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useQuoteBag needs QuoteBagProvider");
  return ctx;
}
