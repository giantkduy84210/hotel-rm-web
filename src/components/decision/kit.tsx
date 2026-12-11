"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "cn";

/* One layout for every task screen: what you enter on the left, the answer
   on the right, read top to bottom. No boxes inside boxes. */

export function TaskLayout({ inputs, children }: { inputs: ReactNode; children: ReactNode }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
      <aside className="space-y-5 rounded-2xl border bg-card p-5 shadow-card lg:sticky lg:top-20">{inputs}</aside>
      <section className="min-w-0 space-y-4">{children}</section>
    </div>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[12px] leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  columns,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  columns?: number;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="grid gap-1 rounded-xl bg-muted p-1"
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-lg px-2 py-1.5 text-[13px] font-medium transition-colors",
              active ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Months a manager can plan from today (31 Aug 2017). */
export const PLAN_MONTHS = [
  { month: 9, label: "September 2017", short: "Sep" },
  { month: 10, label: "October 2017", short: "Oct" },
  { month: 11, label: "November 2017", short: "Nov" },
  { month: 12, label: "December 2017", short: "Dec" },
];

export function MonthPicker({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  return (
    <Field label="Month (2017)">
      <Segmented
        ariaLabel="Month"
        options={PLAN_MONTHS.map((m) => ({ value: m.month, label: m.short }))}
        value={value}
        onChange={onChange}
      />
    </Field>
  );
}

export type Tone = "good" | "warn" | "bad" | "neutral";

const TONE: Record<Tone, string> = {
  good: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/30",
  warn: "bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/30",
  bad: "bg-red-50 text-red-800 ring-red-200 dark:bg-red-500/10 dark:text-red-200 dark:ring-red-500/30",
  neutral: "bg-muted text-muted-foreground ring-border",
};

export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ring-1", TONE[tone])}>
      {children}
    </span>
  );
}

/** The one answer of the screen: what to do, in big type, and one sentence. */
export function Answer({
  label,
  value,
  unit,
  status,
  children,
  dim,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  status?: { tone: Tone; text: ReactNode };
  children?: ReactNode;
  dim?: boolean;
}) {
  return (
    <div className={cn("rounded-2xl border bg-card p-6 shadow-card transition-opacity", dim && "opacity-60")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[14px] font-medium text-muted-foreground">{label}</p>
        {status ? <Chip tone={status.tone}>{status.text}</Chip> : null}
      </div>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <span className="text-[44px] font-semibold leading-none tracking-tight text-foreground sm:text-[52px]">{value}</span>
        {unit ? <span className="text-[18px] font-medium text-muted-foreground">{unit}</span> : null}
      </p>
      {children ? <div className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-foreground/80">{children}</div> : null}
    </div>
  );
}

/** Supporting numbers as a plain list: label on the left, number on the right. */
export function Facts({
  title,
  rows,
  dim,
}: {
  title?: ReactNode;
  rows: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: Tone; onClick?: () => void }[];
  dim?: boolean;
}) {
  return (
    <div className={cn("rounded-2xl border bg-card shadow-card transition-opacity", dim && "opacity-60")}>
      {title ? <p className="border-b px-5 py-3 text-[14px] font-semibold text-foreground">{title}</p> : null}
      <dl className="divide-y">
        {rows.map((r, i) => {
          const body = (
            <>
              <dt className="min-w-0">
                <span className="block text-[14px] text-foreground">{r.label}</span>
                {r.hint ? <span className="block text-[12px] text-muted-foreground">{r.hint}</span> : null}
              </dt>
              <dd
                className={cn(
                  "shrink-0 text-right text-[16px] font-semibold tabular-nums",
                  r.tone === "good" && "text-emerald-700 dark:text-emerald-300",
                  r.tone === "warn" && "text-amber-700 dark:text-amber-300",
                  r.tone === "bad" && "text-red-700 dark:text-red-300",
                  (!r.tone || r.tone === "neutral") && "text-foreground",
                )}
              >
                {r.value}
              </dd>
              {r.onClick ? <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
            </>
          );
          return r.onClick ? (
            <button key={i} type="button" onClick={r.onClick} className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-muted/50">
              {body}
            </button>
          ) : (
            <div key={i} className="flex items-center justify-between gap-4 px-5 py-3">
              {body}
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function Tip({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl bg-muted/60 px-5 py-4 text-[14px] leading-relaxed text-foreground/80">
      {icon ? <span className="mt-0.5 shrink-0 text-primary-ink">{icon}</span> : null}
      <div>{children}</div>
    </div>
  );
}

export function Waiting({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-dashed bg-card/60 p-8 text-center text-[14px] text-muted-foreground">
      {children}
    </div>
  );
}
