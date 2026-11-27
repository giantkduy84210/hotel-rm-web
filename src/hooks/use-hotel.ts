"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "hotel-rm.selected-hotel";

/**
 * Hotel selection shared across pages and persisted to localStorage.
 * `hydrated` flips true after the stored value has been read, so pages can
 * delay their first fetch until the real hotel code is known.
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

  const setHotel = (code: string) => {
    setHotelState(code);
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // ignore persistence failures
    }
  };

  return { hotel, setHotel, hydrated };
}
