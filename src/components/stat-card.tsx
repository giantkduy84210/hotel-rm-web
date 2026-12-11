"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";

/** Eases 0 → target over `ms`; restarts whenever the target changes. */
function useCountUp(target: number, ms = 800): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setN(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return n;
}

export function CountValue({ value, format }: { value: number; format: (n: number) => string }) {
  const n = useCountUp(value);
  return <>{format(n)}</>;
}

/** A 64×22 sparkline — draws itself in, then grows on card hover. */
function Sparkline({ values }: { values: number[] }) {
  const [drawn, setDrawn] = useState(false);
  const key = values.length + ":" + values[values.length - 1];
  useEffect(() => {
    const raf = requestAnimationFrame(() => setDrawn(true));
    return () => {
      cancelAnimationFrame(raf);
      setDrawn(false);
    };
  }, [key]);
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
      className="shrink-0 origin-right transition-transform duration-300 group-hover:scale-125"
    >
      <polyline
        pathLength={1}
        style={{
          strokeDasharray: 1,
          strokeDashoffset: drawn ? 0 : 1,
          transition: "stroke-dashoffset 1s ease-out",
        }}
        points={d}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-primary/60"
      />
      <circle
        cx={lx}
        cy={ly}
        r={2}
        className="fill-primary transition-opacity duration-300 delay-700"
        style={{ opacity: drawn ? 1 : 0 }}
      />
    </svg>
  );
}

const ACCENTS = {
  blue: { tile: "bg-primary/10 text-primary-ink", glow: "rgba(59,110,246,0.10)", border: "hover:border-primary/40", bar: "bg-primary" },
  amber: { tile: "bg-amber-500/10 text-amber-600", glow: "rgba(245,158,11,0.12)", border: "hover:border-amber-400/60", bar: "bg-amber-500" },
  green: { tile: "bg-emerald-500/10 text-emerald-600", glow: "rgba(16,185,129,0.10)", border: "hover:border-emerald-400/60", bar: "bg-emerald-500" },
  violet: { tile: "bg-violet-500/10 text-violet-600", glow: "rgba(139,92,246,0.10)", border: "hover:border-violet-400/60", bar: "bg-violet-500" },
} as const;

/** Bar that fills from empty to `pct` after mount (and again on replay). */
export function ProgressFill({ pct, className }: { pct: number; className: string }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setW(pct));
    return () => cancelAnimationFrame(raf);
  }, [pct]);
  return (
    <span
      className={cn("block h-full rounded-full transition-[width] duration-1000 ease-out", className)}
      style={{ width: `${Math.min(100, Math.max(0, w))}%` }}
    />
  );
}

export interface StatCardProps {
  /** Label above the value. */
  label: ReactNode;
  /** Pre-formatted figure. */
  value: string;
  /** Short context line under the value. */
  sub?: ReactNode;
  /** The headline figure of the grid. */
  dominant?: boolean;
  /** Paint the value in the primary (blue) colour — the focus metric. */
  highlight?: boolean;
  tone?: "default" | "positive" | "negative";
  /** Tiny series rendered beside the value. */
  sparkline?: number[];
  /** Fill bar under the figure, 0–100 (e.g. occupancy). */
  progress?: number;
  /** Colour of the icon tile and the cursor glow. */
  accent?: "blue" | "amber" | "green" | "violet";
  /** Small icon tile before the label. */
  icon?: ReactNode;
  /** Roll the figure up from zero; `value` is the fallback text. */
  count?: { value: number; format: (n: number) => string };
  /** No glow, lift or replay: a figure to read, nothing to play with. */
  plain?: boolean;
  /** Entrance delay in ms (staggers a row of cards). */
  delay?: number;
  className?: string;
}

export function StatCard({
  label,
  value,
  sub,
  dominant = false,
  highlight = false,
  tone = "default",
  sparkline,
  icon,
  count,
  progress,
  accent = "blue",
  plain = false,
  delay = 0,
  className,
}: StatCardProps) {
  // clicking replays the count-up; moving the pointer drags a soft glow
  const [replay, setReplay] = useState(0);
  const [glow, setGlow] = useState<{ x: number; y: number } | null>(null);
  const ac = ACCENTS[accent];
  return (
    <div
      style={{ animationDelay: `${delay}ms`, animationFillMode: "backwards" }}
      onClick={plain ? undefined : () => setReplay((n) => n + 1)}
      onPointerMove={
        plain
          ? undefined
          : (e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setGlow({ x: e.clientX - r.left, y: e.clientY - r.top });
            }
      }
      onPointerLeave={plain ? undefined : () => setGlow(null)}
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-card p-5 shadow-card animate-in fade-in slide-in-from-bottom-2 duration-500",
        !plain && "cursor-default select-none transition-all hover:-translate-y-0.5 hover:shadow-pop active:scale-[0.985]",
        ac.border,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: glow ? 1 : 0,
          background: glow
            ? `radial-gradient(180px circle at ${glow.x}px ${glow.y}px, ${ac.glow}, transparent 70%)`
            : undefined,
        }}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="relative flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
          {icon ? (
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6",
                ac.tile,
              )}
            >
              {icon}
            </span>
          ) : null}
          {label}
        </p>
        {sparkline && sparkline.length > 1 ? (
          <Sparkline values={sparkline} />
        ) : null}
      </div>

      <p
        className={cn(
          "relative mt-2 font-semibold tracking-tight tabular-nums text-foreground",
          dominant ? "text-[28px]" : "text-[22px]",
          tone === "positive" && "text-up",
          tone === "negative" && "text-down",
          highlight && "text-primary",
        )}
      >
        {count ? (
          <CountValue key={replay} value={count.value} format={count.format} />
        ) : (
          value
        )}
      </p>

      {sub ? (
        <div className="mt-1.5 text-xs text-muted-foreground">{sub}</div>
      ) : null}

      {progress != null ? (
        <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <ProgressFill key={replay} pct={progress} className={ac.bar} />
        </div>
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
