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
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex h-9 w-full flex-nowrap items-stretch rounded-lg bg-muted p-0.5",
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
              "h-full flex-1 whitespace-nowrap rounded-md px-3 text-[12.5px] font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground shadow-xs"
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
              "h-7 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
