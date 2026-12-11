"use client";

import { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { DEFAULT_LEVELS, useNightLevels, validLevels } from "@/hooks/use-night-levels";
import { WALK_COST_LEVELS, useWalkCostDefault } from "@/hooks/use-walk-cost";
import { Segmented } from "@/components/decision/kit";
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

/** What the hotel usually pays to move a guest to another hotel. */
export function WalkCostForm() {
  const { value, set } = useWalkCostDefault();
  return (
    <div className="space-y-3">
      <Segmented ariaLabel="Usual cost of moving a guest" options={WALK_COST_LEVELS} value={value} onChange={set} />
      <p className="text-[13px] text-muted-foreground">
        Low is 1.25 times the month&apos;s average rate, usual 1.5 times, high 2 times. Booking limits and Coming nights start from this; each screen can still try another level.
      </p>
    </div>
  );
}
