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

/**
 * Segmented control — hairline-boxed options, the selected one inked
 * over in solid. The web equivalent of a row of radio field on a
 * printed form.
 */
export function ToggleGroup<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: ToggleGroupProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex h-9 w-full items-stretch rounded-md border border-hairline-strong p-0.5",
        className,
      )}
    >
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
              "h-full flex-1 rounded-[4px] px-3 text-[12.5px] font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-ink-secondary hover:text-ink",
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
  ariaLabel: string;
  className?: string;
}

/**
 * Multi-select dimension toggles — small mono chips with hairline
 * borders; the pressed ones are inked. Toggling off the last value is
 * allowed; the parent decides what an empty selection shows.
 */
export function MultiToggleGroup<T extends string | number>({
  options,
  values,
  onChange,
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
            className={cn(
              "h-7 rounded-[4px] border px-2.5 font-mono text-[12px] font-medium transition-colors",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-hairline-strong bg-transparent text-ink-secondary hover:border-ink-muted hover:text-ink",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
