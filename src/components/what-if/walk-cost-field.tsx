"use client";

import { useState } from "react";
import { cn } from "cn";
import { ToggleGroup } from "@/components/olap/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export const WALK_COST_DEFAULT = 1.5;
const MIN = 0.5;
const MAX = 5;
const PRESETS = [
  { value: "1.25", label: "×1.25" },
  { value: "1.5", label: "×1.5" },
  { value: "2", label: "×2" },
];

const clamp = (v: number) => Math.min(MAX, Math.max(MIN, Math.round(v * 100) / 100));
const group =
  "flex h-10 items-stretch overflow-hidden rounded-lg border border-input bg-background transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20";
const field =
  "min-w-0 flex-1 bg-transparent px-3 text-center text-[15px] font-semibold tabular-nums text-foreground outline-none disabled:opacity-50";
const side =
  "flex shrink-0 items-center border-l bg-muted/60 px-3 text-xs font-medium text-muted-foreground";

/**
 * Cost of walking a guest, shared by the revenue manager (Overbooking tab) and
 * the operations desk (Arrival night). It is stored as a multiple of the
 * month's average rate (what the model takes) and can be entered either as that
 * multiple or directly as euros per guest; the two boxes stay in step.
 */
export function WalkCostField({
  multiple,
  onChange,
  rate,
}: {
  multiple: number;
  onChange: (multiple: number) => void;
  /** The month's average rate in euros; null until it has loaded. */
  rate: number | null;
}) {
  const euros = rate != null ? multiple * rate : null;
  /* The box being typed in shows its draft; the other follows the value. */
  const [draft, setDraft] = useState<{ box: "mult" | "euro"; text: string } | null>(null);
  const multText = draft?.box === "mult" ? draft.text : String(multiple);
  const euroText =
    draft?.box === "euro" ? draft.text : euros != null ? euros.toFixed(2) : "";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Cost of walking a guest
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium normal-case leading-none text-muted-foreground"
                  aria-label="What the walk cost covers"
                >
                  i
                </button>
              }
            />
            <TooltipContent side="top" className="max-w-[260px] text-xs normal-case leading-relaxed">
              Moving a guest to another hotel: the room there, transport and goodwill. The default, 1.5 times the month&apos;s average rate, is our own assumption (no published figure exists); change it to your hotel&apos;s real cost.
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      <ToggleGroup
        ariaLabel="Cost of walking a guest"
        options={PRESETS}
        value={String(multiple)}
        onChange={(v) => {
          setDraft(null);
          onChange(Number(v));
        }}
        className="bg-background"
      />
      <div className="grid items-center gap-2 sm:grid-cols-[210px_auto_240px] sm:justify-start sm:gap-3">
        <label className={group}>
          <input
            id="walk-mult"
            type="number"
            min={MIN}
            max={MAX}
            step={0.05}
            value={multText}
            onChange={(e) => {
              setDraft({ box: "mult", text: e.target.value });
              const v = Number(e.target.value);
              if (e.target.value !== "" && Number.isFinite(v)) onChange(clamp(v));
            }}
            onBlur={() => setDraft(null)}
            aria-label="Walk cost as a multiple of the month's average rate"
            className={field}
          />
          <span className={side}>× average rate</span>
        </label>
        <span className="hidden text-center text-sm text-muted-foreground sm:block" aria-hidden="true">
          =
        </span>
        <label className={group}>
          <span className={cn(side, "border-l-0 border-r")}>€</span>
          <input
            id="walk-euro"
            type="number"
            min={rate != null ? MIN * rate : undefined}
            max={rate != null ? MAX * rate : undefined}
            step={1}
            disabled={rate == null}
            value={euroText}
            onChange={(e) => {
              setDraft({ box: "euro", text: e.target.value });
              const v = Number(e.target.value);
              if (rate != null && rate > 0 && e.target.value !== "" && Number.isFinite(v)) {
                onChange(clamp(v / rate));
              }
            }}
            onBlur={() => setDraft(null)}
            aria-label="Walk cost per guest in euros"
            className={field}
          />
          <span className={side}>per guest</span>
        </label>
      </div>
    </div>
  );
}
