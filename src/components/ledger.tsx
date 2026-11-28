"use client";

import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "cn";

/* ════════════════════════════════════════════════════════════════
   The ledger strip — the replacement for the uniform KPI card grid.
   One hairline-topped row: mono figures, micro labels, tiny
   sparklines, delta arrows. Hierarchy comes from size and weight,
   never from card decoration.
   ════════════════════════════════════════════════════════════════ */

export interface LedgerDelta {
  direction: "up" | "down" | "flat";
  label: string;
}

/** A 64×22 sparkline — plain polyline, no fill, brass end-dot. */
function Sparkline({ values }: { values: number[] }) {
  const w = 64;
  const h = 22;
  const pad = 2;
  const n = values.length;
  if (n < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = pad + (i * (w - pad * 2)) / (n - 1);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return [x, y] as const;
  });
  const d = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[n - 1];

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      className="shrink-0"
    >
      <polyline
        points={d}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-ink-muted"
      />
      <circle cx={lx} cy={ly} r={1.75} className="fill-brass" />
    </svg>
  );
}

export interface LedgerCellProps {
  /** Micro label above the figure, e.g. "Revenue". */
  label: string;
  /** Pre-formatted figure — always mono, always tabular. */
  value: string;
  /** Context line under the figure. */
  sub?: string;
  /** Longer definition, shown on hover of the dotted label. */
  hint?: string;
  /** The single dominant figure of the strip (~32px). */
  dominant?: boolean;
  tone?: "default" | "positive" | "negative";
  delta?: LedgerDelta;
  /** Tiny series rendered beside the figure. */
  sparkline?: number[];
  className?: string;
}

export function LedgerCell({
  label,
  value,
  sub,
  hint,
  dominant = false,
  tone = "default",
  delta,
  sparkline,
  className,
}: LedgerCellProps) {
  const labelEl = <span className="micro-label">{label}</span>;

  return (
    <div className={cn("py-3.5 pr-4 pl-4 first:pl-0 md:first:pl-0", className)}>
      <div className="flex items-start justify-between gap-3">
        {hint ? (
          <Tooltip>
            <TooltipTrigger
              type="button"
              aria-label={`What is ${label}?`}
              className="cursor-help"
            >
              <span className="micro-label border-b border-dotted border-ink-muted">
                {label}
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-[240px] leading-relaxed">
              {hint}
            </TooltipContent>
          </Tooltip>
        ) : (
          labelEl
        )}
        {sparkline && sparkline.length > 1 ? (
          <Sparkline values={sparkline} />
        ) : null}
      </div>

      <p
        className={cn(
          "ledger-figure mt-2 font-medium text-ink",
          dominant ? "text-[30px]" : "text-[19px]",
          tone === "positive" && "text-up",
          tone === "negative" && "text-down",
        )}
      >
        {value}
      </p>

      {delta ? (
        <p
          className={cn(
            "mt-1 flex items-center gap-1 font-mono text-[11px] font-medium",
            delta.direction === "up" && "text-up",
            delta.direction === "down" && "text-down",
            delta.direction === "flat" && "text-ink-secondary",
          )}
        >
          {delta.direction === "up" ? (
            <ArrowUpRight className="size-3" strokeWidth={2} aria-hidden />
          ) : delta.direction === "down" ? (
            <ArrowDownRight className="size-3" strokeWidth={2} aria-hidden />
          ) : (
            <Minus className="size-3" strokeWidth={2} aria-hidden />
          )}
          {delta.label}
        </p>
      ) : null}

      {sub && !delta ? (
        <p className="mt-1.5 text-[12px] leading-snug text-ink-secondary">
          {sub}
        </p>
      ) : null}
    </div>
  );
}

export interface LedgerStripProps {
  children: ReactNode;
  /** Number of cells in the row at ≥md. */
  cols?: 2 | 3 | 4 | 5;
  className?: string;
}

/** Hairline-topped row of ledger cells with vertical hairlines. */
export function LedgerStrip({ children, cols = 4, className }: LedgerStripProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 border-t border-hairline-strong sm:grid-cols-2",
        cols === 2 && "md:grid-cols-2",
        cols === 3 && "md:grid-cols-3",
        cols === 4 && "md:grid-cols-4",
        cols === 5 && "md:grid-cols-5",
        "md:divide-x md:divide-hairline",
        className,
      )}
    >
      {children}
    </div>
  );
}
