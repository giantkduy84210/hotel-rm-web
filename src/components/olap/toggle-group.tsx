"use client";

import { cn } from "cn";

export interface ToggleOption<T extends string | number> {
  value: T;
  label: string;
}

interface ToggleGroupProps<T extends string> {
  options: readonly ToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

/** Segmented control — soft track, blue pill for the selected option. */
export function ToggleGroup<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: ToggleGroupProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-grid h-9 w-full items-stretch rounded-lg bg-muted p-0.5",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {/* the blue pill slides to the chosen option */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0.5 left-0.5 rounded-md bg-primary shadow-xs transition-transform duration-300 ease-[cubic-bezier(.34,1.3,.64,1)]"
        style={{
          width: `calc((100% - 4px) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative z-10 h-full whitespace-nowrap rounded-md px-1.5 text-[12.5px] font-medium transition-colors duration-200",
              active
                ? "text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface MultiToggleGroupProps<T extends string | number> {
  options: readonly ToggleOption<T>[];
  values: readonly T[];
  onChange: (values: T[]) => void;
  /** Double-click a chip to show only that one. */
  onOnly?: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Multi-select dimension toggles — small chips with soft borders;
 * the pressed ones are filled blue. Toggling off the last value is
 * allowed; the parent decides what an empty selection shows.
 */
export function MultiToggleGroup<T extends string | number>({
  options,
  values,
  onChange,
  onOnly,
  ariaLabel,
  className,
}: MultiToggleGroupProps<T>) {
  const toggle = (value: T) => {
    onChange(
      values.includes(value)
        ? values.filter((v) => v !== value)
        : [...values, value],
    );
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      {options.map((option) => {
        const active = values.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(option.value)}
            onDoubleClick={onOnly ? () => onOnly(option.value) : undefined}
            className={cn(
              "h-7 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-all duration-200 active:scale-95",
              active
                ? "border-primary/40 bg-primary/10 text-primary-ink shadow-xs"
                : "border-input bg-card text-muted-foreground/70 hover:border-primary/40 hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
