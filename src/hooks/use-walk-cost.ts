"use client";

import { useEffect, useState } from "react";

/** The hotel's usual cost of moving a guest, as a multiple of the month's
    average rate. Booking limits and Coming nights start from it; a screen can
    still try another level for one answer. */
export const WALK_COST_DEFAULT = 1.5;
export const WALK_COST_LEVELS = [
  { value: 1.25, label: "Low" },
  { value: 1.5, label: "Usual" },
  { value: 2, label: "High" },
];
const KEY = "nightwise.walk-cost";
const EVENT = "nightwise:walk-cost";

export function useWalkCostDefault(): { value: number; set: (v: number) => void } {
  const [value, setValue] = useState(WALK_COST_DEFAULT);
  useEffect(() => {
    const read = () => {
      const v = Number(window.localStorage.getItem(KEY));
      setValue(WALK_COST_LEVELS.some((l) => l.value === v) ? v : WALK_COST_DEFAULT);
    };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return {
    value,
    set: (v) => {
      try {
        if (v === WALK_COST_DEFAULT) window.localStorage.removeItem(KEY);
        else window.localStorage.setItem(KEY, String(v));
      } catch {
        // storage unavailable: the choice lasts until the page is closed
      }
      window.dispatchEvent(new Event(EVENT));
    },
  };
}

/** The level a screen works with: its own one-off choice, else the hotel's usual. */
export function useWalkCost(): [number, (v: number) => void] {
  const { value } = useWalkCostDefault();
  const [own, setOwn] = useState<number | null>(null);
  return [own ?? value, setOwn];
}
