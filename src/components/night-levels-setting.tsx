"use client";

import { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { DEFAULT_LEVELS, useNightLevels, validLevels } from "@/hooks/use-night-levels";
import { WALK_LEVELS, useWalkCost, validWalk, type WalkTimes } from "@/hooks/use-booking-costs";
import { REACTIONS, usePriceSensitivity, validLoss } from "@/hooks/use-price-sensitivity";
import { cn } from "cn";

/** A shortcut to the setting, placed where "full" and "quiet" are shown. */
export function NightLevelsLink({ className }: { className?: string }) {
  const { levels } = useNightLevels();
  const changed = levels.full !== DEFAULT_LEVELS.full || levels.quiet !== DEFAULT_LEVELS.quiet;
  return (
    <Link href="/settings" className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium text-primary-ink hover:underline", className)}>
      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
      What counts as full or quiet
      {changed ? <span className="rounded bg-muted px-1.5 text-[11px] font-normal text-muted-foreground">changed</span> : null}
    </Link>
  );
}

/** The setting itself: from what share of the rooms a night is full or quiet. */
export function NightLevelsForm() {
  const { levels, set, reset } = useNightLevels();
  const [full, setFull] = useState<string | null>(null);
  const [quiet, setQuiet] = useState<string | null>(null);
  const fullText = full ?? String(levels.full);
  const quietText = quiet ?? String(levels.quiet);
  const changed = levels.full !== DEFAULT_LEVELS.full || levels.quiet !== DEFAULT_LEVELS.quiet;
  const wanted = { full: Number(fullText), quiet: Number(quietText) };
  const ok = validLevels(wanted);
  const commit = () => {
    if (ok) {
      set(wanted);
      setFull(null);
      setQuiet(null);
    }
  };
  const field = "h-9 w-20 rounded-md border border-slate-300 bg-background px-2 text-center text-[15px] tabular-nums";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 text-[14px]">
        <label htmlFor="lvl-full" className="text-foreground">Full from</label>
        <input id="lvl-full" inputMode="numeric" className={field} value={fullText} onChange={(e) => setFull(e.target.value)} onBlur={commit} />
        <span className="text-muted-foreground">% of rooms</span>
        <label htmlFor="lvl-quiet" className="ml-4 text-foreground">Quiet under</label>
        <input id="lvl-quiet" inputMode="numeric" className={field} value={quietText} onChange={(e) => setQuiet(e.target.value)} onBlur={commit} />
        <span className="text-muted-foreground">% of rooms</span>
      </div>
      {!ok ? <p className="text-[13px] text-down">Full can be 60–100%. Quiet starts at 20% and stays at least 5 points below full.</p> : null}
      <p className="text-[13px] text-muted-foreground">
        In between, a night is busy. The change is saved as you leave a box, and applies to every hotel you open.
      </p>
      {changed ? (
        <button
          type="button"
          onClick={() => {
            reset();
            setFull(null);
            setQuiet(null);
          }}
          className="text-[13px] font-medium text-primary-ink hover:underline"
        >
          Back to 95% and 70%
        </button>
      ) : null}
    </div>
  );
}

/** How guests react when the rate goes up: how many rooms a 10% rise loses. */
export function PriceSensitivityForm() {
  const { usual, loss, custom, setUsual, setLoss, reset } = usePriceSensitivity();
  const [typed, setTyped] = useState<(string | null)[]>([null, null, null]);
  const texts = loss.map((v, i) => typed[i] ?? String(v));
  const wanted = texts.map(Number) as [number, number, number];
  const ok = validLoss(wanted);
  const commit = () => {
    if (ok) {
      setLoss(wanted);
      setTyped([null, null, null]);
    }
  };
  const field = "h-9 w-16 rounded-md border border-slate-300 bg-background px-2 text-center text-[15px] tabular-nums";
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {REACTIONS.map((r, i) => (
          <li key={r.value} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px]">
            <label className="flex w-36 items-center gap-2 font-medium text-foreground">
              <input type="radio" name="usual-reaction" checked={usual === r.value} onChange={() => setUsual(r.value)} className="size-4 accent-primary" />
              {r.label}
            </label>
            <span className="text-muted-foreground">A 10% higher rate sells about</span>
            <input
              aria-label={`Rooms lost, ${r.label}`}
              inputMode="numeric"
              className={field}
              value={texts[i]}
              onChange={(e) => setTyped((t) => t.map((x, j) => (j === i ? e.target.value : x)))}
              onBlur={commit}
            />
            <span className="text-muted-foreground">% fewer rooms</span>
          </li>
        ))}
      </ul>
      {!ok ? <p className="text-[13px] text-down">Each between 1% and 9%, from a little to a lot in order.</p> : null}
      <p className="text-[13px] text-muted-foreground">
        The marked row is the one Rate for a month answers with; the other two are shown beside it. The data cannot measure how guests react, so these are your own estimates. Until you change them the app assumes 3%, 5% and 7%.
      </p>
      {custom ? (
        <button
          type="button"
          onClick={() => {
            reset();
            setTyped([null, null, null]);
          }}
          className="text-[13px] font-medium text-primary-ink hover:underline"
        >
          Back to 3%, 5% and 7%
        </button>
      ) : null}
    </div>
  );
}

/** What Low, Usual and High mean when a guest has to be moved to another hotel. */
export function BookingCostsForm() {
  const { times, custom, set, reset } = useWalkCost();
  const [typed, setTyped] = useState<(string | null)[]>([null, null, null]);
  const texts = times.map((v, i) => typed[i] ?? String(v));
  const wanted = texts.map(Number) as WalkTimes;
  const ok = texts.every((x) => x.trim() !== "") && validWalk(wanted);
  const commit = () => {
    if (ok) {
      set(wanted);
      setTyped([null, null, null]);
    }
  };
  const field = "h-9 w-20 rounded-md border border-slate-300 bg-background px-2 text-center text-[15px] tabular-nums";
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {WALK_LEVELS.map((l, i) => (
          <li key={l.value} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px]">
            <span className="w-20 font-medium text-foreground">{l.label}</span>
            <span className="text-muted-foreground">Moving a guest costs</span>
            <input
              aria-label={`Moving a guest, ${l.label}`}
              inputMode="decimal"
              className={field}
              value={texts[i]}
              onChange={(e) => setTyped((c) => c.map((x, j) => (j === i ? e.target.value : x)))}
              onBlur={commit}
            />
            <span className="text-muted-foreground">times the night&apos;s average rate</span>
          </li>
        ))}
      </ul>
      {!ok ? <p className="text-[13px] text-down">Each between 0.5 and 5, from low to high in order.</p> : null}
      <p className="text-[13px] text-muted-foreground">
        The room at the other hotel, the transport and the goodwill. Booking limits and Coming nights offer these three as the choice; until you change them the app uses 1.25, 1.5 and 2.
      </p>
      {custom ? (
        <button
          type="button"
          onClick={() => {
            reset();
            setTyped([null, null, null]);
          }}
          className="text-[13px] font-medium text-primary-ink hover:underline"
        >
          Back to 1.25, 1.5 and 2
        </button>
      ) : null}
    </div>
  );
}
