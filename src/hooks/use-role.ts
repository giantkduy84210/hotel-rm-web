"use client";

import { useEffect, useState } from "react";

export type Role = "rm" | "res" | "fo";

export const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "rm", label: "Revenue manager", hint: "Plans the month and the week" },
  { value: "res", label: "Reservations", hint: "Answers group requests" },
  { value: "fo", label: "Front office", hint: "Runs the arrival nights" },
];

const STORAGE_KEY = "hotel-rm.role";
const CHANGE_EVENT = "hotel-rm:role";

const isRole = (v: unknown): v is Role => v === "rm" || v === "res" || v === "fo";
/* The old two-role build stored "ops" (group quotes and arrival nights). */
const fromStored = (v: string | null): Role | null =>
  v === "ops" ? "res" : isRole(v) ? v : null;

/**
 * The active role, shared by every screen and persisted to localStorage (same
 * pattern as the hotel selection). The role is a task view, not access
 * control: it changes what the Decision screen shows.
 */
export function useRole(): {
  role: Role;
  setRole: (role: Role) => void;
  hydrated: boolean;
} {
  const [role, setRoleState] = useState<Role>("rm");
  const [hydrated, setHydrated] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration of
     persisted state; cannot read localStorage during SSR render */
  useEffect(() => {
    try {
      const saved = fromStored(window.localStorage.getItem(STORAGE_KEY));
      if (saved) setRoleState(saved);
    } catch {
      // storage unavailable; keep default
    }
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    const onSameTab = (event: Event) => {
      const value = (event as CustomEvent<Role>).detail;
      if (isRole(value)) setRoleState(value);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && isRole(event.newValue)) {
        setRoleState(event.newValue);
      }
    };
    window.addEventListener(CHANGE_EVENT, onSameTab);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onSameTab);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setRole = (next: Role) => {
    setRoleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore persistence failures
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
  };

  return { role, setRole, hydrated };
}
