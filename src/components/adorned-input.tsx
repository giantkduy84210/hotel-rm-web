"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "cn";

interface AdornedInputProps
  extends Omit<ComponentProps<typeof Input>, "className"> {
  /** Unit rendered inside the field — "€" or "%". */
  adornment: string;
  /** Side the adornment sits on; the input is padded on that side. */
  side?: "left" | "right";
  /** Classes for the wrapper (width etc.) — the input fills it. */
  className?: string;
}

/**
 * Input with an inset unit adornment (€ / %) — a small wrapper around
 * ui/input. The adornment is aria-hidden; screen readers rely on the
 * field's label carrying the unit.
 */
export function AdornedInput({
  adornment,
  side = "left",
  className,
  ...props
}: AdornedInputProps) {
  return (
    <div className={cn("relative w-full", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-y-0 flex items-center text-[13px] font-medium text-muted-foreground/80",
          side === "left" ? "left-2.5" : "right-2.5",
        )}
      >
        {adornment}
      </span>
      <Input
        className={cn("tabular-nums", side === "left" ? "pl-7" : "pr-7")}
        {...props}
      />
    </div>
  );
}
