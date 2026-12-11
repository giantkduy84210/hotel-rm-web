"use client";

import { useEffect, useState } from "react";
import { ACCOUNTS, type Account, type Role } from "@/lib/accounts";

export type { Role } from "@/lib/accounts";

const USER_KEY = "hotel-rm.user";
const ROLE_KEY = "hotel-rm.role";
const CHANGE_EVENT = "hotel-rm:session";

const find = (u: string | null) => ACCOUNTS.find((a) => a.username === u) ?? null;

/** The signed-in person, kept in localStorage and shared by every screen. */
export function useSession(): {
  account: Account | null;
  hydrated: boolean;
  signIn: (username: string, password: string) => Account | null;
  signOut: () => void;
} {
  const [account, setAccount] = useState<Account | null>(null);
  const [hydrated, setHydrated] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration of
     persisted state; cannot read localStorage during SSR render */
  useEffect(() => {
    try {
      setAccount(find(window.localStorage.getItem(USER_KEY)));
    } catch {
      // storage unavailable: signed out
    }
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    const sync = () => setAccount(find(window.localStorage.getItem(USER_KEY)));
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const signIn = (username: string, password: string) => {
    const a = ACCOUNTS.find(
      (x) => x.username === username.trim().toLowerCase() && x.password === password,
    );
    if (!a) return null;
    window.localStorage.setItem(USER_KEY, a.username);
    window.localStorage.setItem(ROLE_KEY, a.role);
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return a;
  };

  const signOut = () => {
    window.localStorage.removeItem(USER_KEY);
    window.localStorage.removeItem(ROLE_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return { account, hydrated, signIn, signOut };
}

/** The role of the signed-in person (revenue manager when signed out). */
export function useRole(): { role: Role; hydrated: boolean } {
  const { account, hydrated } = useSession();
  return { role: account?.role ?? "rm", hydrated };
}
