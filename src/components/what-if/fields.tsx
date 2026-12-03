"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "cn";

/** − [ value ] + with a unit, for whole numbers. */
export function Stepper({
  id,
  label,
  value,
  min,
  max,
  unit,
  onChange,
  invalid,
  stacked,
}: {
  stacked?: boolean;
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (n: number) => void;
  invalid?: boolean;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const btn =
    "flex size-8 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-all hover:border-primary/50 hover:text-primary active:scale-90 disabled:opacity-40";
  return (
    <div className={cn("flex gap-3", stacked ? "flex-col items-start gap-2" : "items-center justify-between")}>
      <label htmlFor={id} className={cn("font-medium", stacked ? "text-xs uppercase tracking-wide text-muted-foreground" : "text-[13px] text-foreground")}>
        {label}
      </label>
      <span className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`${label}: one less`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - 1))}
          className={btn}
        >
          <Minus className="size-3.5" />
        </button>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={1}
          value={value}
          aria-invalid={invalid}
          onChange={(e) => {
            if (e.target.value === "") return;
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(Math.max(min, Math.round(v)));
          }}
          className="h-8 w-14 rounded-lg border border-input bg-background px-1 text-center text-[13px] font-semibold tabular-nums text-foreground outline-none focus-visible:border-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <button
          type="button"
          aria-label={`${label}: one more`}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + 1))}
          className={btn}
        >
          <Plus className="size-3.5" />
        </button>
        <span className="w-10 text-xs text-muted-foreground">{unit}</span>
      </span>
    </div>
  );
}

/** Range slider that fills with the primary colour up to the thumb. */
export function Slider({
  value,
  min,
  max,
  step = 1,
  label,
  onChange,
  className,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  label: string;
  onChange: (n: number) => void;
  className?: string;
}) {
  const pct = max > min ? ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={Math.min(max, Math.max(min, value))}
      onChange={(e) => onChange(Number(e.target.value))}
      className={cn("lux-range h-1.5 w-full cursor-pointer appearance-none rounded-full", className)}
      style={{
        background: `linear-gradient(to right, var(--color-primary) ${pct}%, var(--color-muted) ${pct}%)`,
      }}
    />
  );
}

/** Small pill button for one-tap presets. */
export function Chip({
  children,
  onClick,
  active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all active:scale-95",
        active
          ? "border-primary/40 bg-primary/10 text-primary-ink"
          : "border-input text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** Compact − n + for table rows; no label or unit. */
export function MiniStepper({
  value,
  min,
  max,
  label,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  onChange: (n: number) => void;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const btn =
    "flex size-8 shrink-0 items-center justify-center rounded-md border border-input bg-background text-muted-foreground transition-all hover:border-primary/50 hover:text-primary active:scale-90 disabled:opacity-40";
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" aria-label={`${label}: one less`} disabled={value <= min} onClick={() => onChange(clamp(value - 1))} className={btn}>
        <Minus className="size-3" />
      </button>
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          if (e.target.value === "") return;
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(clamp(v));
        }}
        className="h-8 w-11 rounded-md border border-input bg-background px-0.5 text-center text-[13px] font-semibold tabular-nums text-foreground outline-none focus-visible:border-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(clamp(value + 1))} className={btn}>
        <Plus className="size-3" />
      </button>
    </span>
  );
}
