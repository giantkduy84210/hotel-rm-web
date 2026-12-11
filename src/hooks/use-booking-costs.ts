"use client";

import { useEffect, useState } from "react";

/** What "Low", "Usual" and "High" mean when a guest has to be moved to another
    hotel: how many times the night's average rate it costs. The hotel sets the
    three once; Booking limits and Coming nights offer them as the choice. */
export type WalkLevel = "low" | "usual" | "high";
export const WALK_LEVELS: { value: WalkLevel; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "usual", label: "Usual" },
  { value: "high", label: "High" },
];
export type WalkTimes = [number, number, number];
export const DEFAULT_WALK: WalkTimes = [1.25, 1.5, 2];
const KEY = "nightwise.walk-cost";
const EVENT = "nightwise:walk-cost";

export function validWalk(w: unknown): w is WalkTimes {
  return Array.isArray(w) && w.length === 3 && w.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0.5 && x <= 5) && w[0] <= w[1] && w[1] <= w[2];
}

export function useWalkCost() {
  const [times, setTimes] = useState<WalkTimes>(DEFAULT_WALK);
  const [custom, setCustom] = useState(false);
  const [level, setLevel] = useState<WalkLevel>("usual");
  useEffect(() => {
    const read = () => {
      try {
        const s = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
        setTimes(validWalk(s) ? s : DEFAULT_WALK);
        setCustom(validWalk(s));
      } catch {
        setTimes(DEFAULT_WALK);
        setCustom(false);
      }
    };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  const write = (w: WalkTimes | null) => {
    try {
      if (w) window.localStorage.setItem(KEY, JSON.stringify(w));
      else window.localStorage.removeItem(KEY);
    } catch {
      // storage unavailable: the choice lasts until the page is closed
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return {
    times,
    custom,
    level,
    setLevel,
    /** The multiple of the night's rate for the chosen level. */
    multiple: times[WALK_LEVELS.findIndex((l) => l.value === level)],
    set: (w: WalkTimes) => validWalk(w) && write(w),
    reset: () => write(null),
  };
}
