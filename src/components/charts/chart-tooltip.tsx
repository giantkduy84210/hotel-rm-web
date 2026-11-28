"use client";

import type { ReactNode } from "react";

export interface TooltipEntry {
  name?: string | number;
  value?: number | string | null;
  dataKey?: string | number;
  color?: string;
  payload?: Record<string, unknown>;
}

export interface RechartsTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: TooltipEntry[];
}

export interface TooltipItem {
  label: string;
  value: string;
  color?: string;
}

/**
 * Shared tooltip shell — a clean white card over the chart.
 */
export function ChartTooltip({
  title,
  items,
}: {
  title: ReactNode;
  items: TooltipItem[];
}) {
  return (
    <div className="min-w-44 rounded-lg border bg-popover px-3 py-2.5 text-xs shadow-pop">
      <p className="mb-1.5 text-[12px] font-semibold text-foreground">{title}</p>
      <div className="space-y-1">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-6"
          >
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {item.color ? (
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
              ) : null}
              {item.label}
            </span>
            <span className="font-medium tabular-nums text-foreground">
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
