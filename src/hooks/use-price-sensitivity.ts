"use client";

import { useEffect, useState } from "react";

/** How many rooms a 10% higher rate loses, for each of the three ways guests
    can react. The data cannot measure this, so the hotel states it. */
export type Reaction = "little" | "normal" | "strong";
export const REACTIONS: { value: Reaction; label: string }[] = [
  { value: "little", label: "A little" },
  { value: "normal", label: "As usual" },
  { value: "strong", label: "A lot" },
];
/** What the app assumes until the hotel says otherwise (rounded: -0.3, -0.5, -0.8). */
export const DEFAULT_LOSS: [number, number, number] = [3, 5, 7];

interface Saved {
  usual: Reaction;
  loss: [number, number, number] | null;
}
const KEY = "nightwise.price-sensitivity";
const EVENT = "nightwise:price-sensitivity";

/** A 10% higher rate losing x% of the rooms, as the elasticity the model uses. */
export const toElasticity = (lossPct: number) => Math.log(1 - lossPct / 100) / Math.log(1.1);

export function validLoss(l: number[]): boolean {
  return l.length === 3 && l.every((x) => Number.isFinite(x) && x >= 1 && x <= 9) && l[0] <= l[1] && l[1] <= l[2];
}

export function usePriceSensitivity() {
  const [saved, setSaved] = useState<Saved>({ usual: "normal", loss: null });
  useEffect(() => {
    const read = () => {
      try {
        const s = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Saved | null;
        setSaved(
          s && REACTIONS.some((r) => r.value === s.usual) && (s.loss == null || validLoss(s.loss))
            ? s
            : { usual: "normal", loss: null },
        );
      } catch {
        setSaved({ usual: "normal", loss: null });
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
  const write = (s: Saved | null) => {
    try {
      if (s) window.localStorage.setItem(KEY, JSON.stringify(s));
      else window.localStorage.removeItem(KEY);
    } catch {
      // storage unavailable: the choice lasts until the page is closed
    }
    window.dispatchEvent(new Event(EVENT));
  };
  const loss = saved.loss ?? DEFAULT_LOSS;
  return {
    usual: saved.usual,
    loss,
    custom: saved.loss != null,
    /** The three levels in the form the model takes, only when the hotel changed them. */
    sensitivities: saved.loss ? saved.loss.map(toElasticity) : undefined,
    setUsual: (u: Reaction) => write({ ...saved, usual: u }),
    setLoss: (l: [number, number, number]) => validLoss(l) && write({ ...saved, loss: l }),
    reset: () => write(null),
  };
}
