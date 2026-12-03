"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "hotel-rm.selected-hotel";
const CHANGE_EVENT = "hotel-rm:selected-hotel";

/**
 * Hotel selection shared across pages and persisted to localStorage.
 * `hydrated` flips true after the stored value has been read, so pages can
 * delay their first fetch until the real hotel code is known.
 *
 * In addition to localStorage, a same-tab event keeps every mounted instance
 * in sync. That matters on the Decision page, where the four task panels stay
 * mounted so their results survive tab switches: changing the hotel in one
 * task must update the others (and mark their results stale), not leave each
 * panel on a different property.
 */
export function useSelectedHotel(): {
  hotel: string;
  setHotel: (code: string) => void;
  hydrated: boolean;
} {
  const [hotel, setHotelState] = useState("H1");
  const [hydrated, setHydrated] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration of
     persisted state; cannot read localStorage during SSR render */
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "H1" || saved === "H2") setHotelState(saved);
    } catch {
      // storage unavailable; keep default
    }
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    const onSameTabChange = (event: Event) => {
      const code = (event as CustomEvent<string>).detail;
      if (code === "H1" || code === "H2") setHotelState(code);
    };
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === STORAGE_KEY &&
        (event.newValue === "H1" || event.newValue === "H2")
      ) {
        setHotelState(event.newValue);
      }
    };
    window.addEventListener(CHANGE_EVENT, onSameTabChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onSameTabChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setHotel = (code: string) => {
    setHotelState(code);
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // ignore persistence failures
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: code }));
  };

  return { hotel, setHotel, hydrated };
}
