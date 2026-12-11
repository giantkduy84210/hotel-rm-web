"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { DEFAULT_LEVELS, useNightLevels, validLevels } from "@/hooks/use-night-levels";
import { cn } from "cn";

/** One place to say what counts as a full or a quiet night. */
export function NightLevelsSetting({ className }: { className?: string }) {
  const { levels, set, reset } = useNightLevels();
  const [open, setOpen] = useState(false);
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
  const field = "h-8 w-16 rounded-md border border-slate-300 bg-background px-2 text-center text-[14px] tabular-nums";
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary-ink hover:underline"
      >
        <SlidersHorizontal className="size-3.5" aria-hidden="true" />
        What counts as full or quiet
        {changed ? <span className="rounded bg-muted px-1.5 text-[11px] text-muted-foreground">changed</span> : null}
      </button>
      {open ? (
        <div className="mt-2 space-y-2 rounded-lg border bg-muted/40 p-3 text-[13px] text-foreground/80">
          <p>Share of the rooms expected to be sold. Overview, Forecast and Coming nights all follow this.</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
            <label htmlFor="lvl-full">Full from</label>
            <input id="lvl-full" inputMode="numeric" className={field} value={fullText} onChange={(e) => setFull(e.target.value)} onBlur={commit} />
            <span>%</span>
            <label htmlFor="lvl-quiet" className="ml-2">Quiet under</label>
            <input id="lvl-quiet" inputMode="numeric" className={field} value={quietText} onChange={(e) => setQuiet(e.target.value)} onBlur={commit} />
            <span>%</span>
            <button
              type="button"
              onClick={() => {
                reset();
                setFull(null);
                setQuiet(null);
              }}
              className={cn("ml-2 text-[13px] font-medium text-primary-ink hover:underline", !changed && "invisible")}
            >
              Back to 95% and 70%
            </button>
          </div>
          {!ok ? <p className="text-[12px] text-down">Full can be 60–100% and quiet from 20%, at least 5 points below full.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
