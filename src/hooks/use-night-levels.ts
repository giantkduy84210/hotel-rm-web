"use client";

import { useEffect, useState } from "react";

/** What counts as a full or a quiet night, as a share of the rooms. The hotel
    sets it once and every screen that says Full, Busy or Quiet follows it. */
export interface NightLevels {
  full: number;
  quiet: number;
}

export const DEFAULT_LEVELS: NightLevels = { full: 95, quiet: 70 };
const KEY = "nightwise.night-levels";
const EVENT = "nightwise:night-levels";

export type Level = "full" | "busy" | "quiet";

export function levelOf(rooms: number, capacity: number, l: NightLevels): Level {
  if (!capacity) return "busy";
  const share = (100 * rooms) / capacity;
  return share >= l.full ? "full" : share < l.quiet ? "quiet" : "busy";
}

export function validLevels(l: unknown): l is NightLevels {
  const v = l as NightLevels;
  return !!v && Number.isInteger(v.full) && Number.isInteger(v.quiet) && v.full <= 100 && v.full >= 60 && v.quiet >= 20 && v.quiet <= v.full - 5;
}

export function useNightLevels(): { levels: NightLevels; set: (l: NightLevels) => boolean; reset: () => void } {
  const [levels, setLevels] = useState<NightLevels>(DEFAULT_LEVELS);

  useEffect(() => {
    const read = () => {
      try {
        const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
        setLevels(validLevels(saved) ? saved : DEFAULT_LEVELS);
      } catch {
        setLevels(DEFAULT_LEVELS);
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

  const save = (l: NightLevels | null) => {
    try {
      if (l) window.localStorage.setItem(KEY, JSON.stringify(l));
      else window.localStorage.removeItem(KEY);
    } catch {
      // storage unavailable: the change only lasts until the page is closed
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return {
    levels,
    set: (l) => {
      if (!validLevels(l)) return false;
      save(l);
      return true;
    },
    reset: () => save(null),
  };
}
