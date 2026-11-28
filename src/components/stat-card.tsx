"use client";

import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "cn";

/** A 64×22 sparkline — plain polyline with a blue end-dot. */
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
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-primary/60"
      />
      <circle cx={lx} cy={ly} r={2} className="fill-primary" />
    </svg>
  );
}

export interface StatDelta {
  direction: "up" | "down" | "flat";
  label: string;
}

export interface StatCardProps {
  /** Label above the value. */
  label: string;
  /** Pre-formatted figure. */
  value: string;
  /** Short context line under the value. */
  sub?: string;
  /** The headline figure of the grid. */
  dominant?: boolean;
  tone?: "default" | "positive" | "negative";
  delta?: StatDelta;
  /** Tiny series rendered beside the value. */
  sparkline?: number[];
  className?: string;
}

export function StatCard({
  label,
  value,
  sub,
  dominant = false,
  tone = "default",
  delta,
  sparkline,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-card p-5 shadow-card",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        {sparkline && sparkline.length > 1 ? (
          <Sparkline values={sparkline} />
        ) : null}
      </div>

      <p
        className={cn(
          "mt-2 font-semibold tracking-tight tabular-nums text-foreground",
          dominant ? "text-[28px]" : "text-[22px]",
          tone === "positive" && "text-up",
          tone === "negative" && "text-down",
        )}
      >
        {value}
      </p>

      {delta ? (
        <p
          className={cn(
            "mt-1.5 flex items-center gap-1 text-xs font-medium",
            delta.direction === "up" && "text-up",
            delta.direction === "down" && "text-down",
            delta.direction === "flat" && "text-muted-foreground",
          )}
        >
          {delta.direction === "up" ? (
            <ArrowUpRight className="size-3.5" strokeWidth={2} aria-hidden />
          ) : delta.direction === "down" ? (
            <ArrowDownRight className="size-3.5" strokeWidth={2} aria-hidden />
          ) : (
            <Minus className="size-3.5" strokeWidth={2} aria-hidden />
          )}
          {delta.label}
        </p>
      ) : sub ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{sub}</p>
      ) : null}
    </div>
  );
}

export function StatGrid({
  children,
  cols = 4,
  className,
}: {
  children: ReactNode;
  cols?: 2 | 3 | 4;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2",
        cols === 3 && "lg:grid-cols-3",
        cols === 4 && "lg:grid-cols-4",
        className,
      )}
    >
      {children}
    </div>
  );
}
