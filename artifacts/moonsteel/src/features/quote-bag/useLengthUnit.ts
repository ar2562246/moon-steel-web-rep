"use client";

import { useCallback, useSyncExternalStore } from "react";
import { isLengthUnit, type LengthUnit } from "@/lib/quote/units";

const KEY = "ms-length-unit";
const EVENT = "ms-length-unit";

function read(): LengthUnit {
  try {
    const v = window.localStorage.getItem(KEY);
    return isLengthUnit(v) ? v : "mm";
  } catch {
    return "mm";
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** The visitor's display unit for sizes, remembered in this browser and shared by every quote screen. */
export function useLengthUnit(): [LengthUnit, (u: LengthUnit) => void] {
  const unit = useSyncExternalStore(subscribe, read, () => "mm" as LengthUnit);
  const set = useCallback((u: LengthUnit) => {
    try {
      window.localStorage.setItem(KEY, u);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [unit, set];
}
