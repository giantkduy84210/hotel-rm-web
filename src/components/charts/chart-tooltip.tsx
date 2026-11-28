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
 * Shared tooltip shell — a slip of paper over the chart: hairline border,
 * mono figures, no heavy chrome.
 */
export function ChartTooltip({
  title,
  items,
}: {
  title: ReactNode;
  items: TooltipItem[];
}) {
  return (
    <div className="min-w-44 rounded-md border border-hairline-strong bg-popover px-3 py-2 text-xs shadow-sm">
      <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-ink">
        {title}
      </p>
      <div className="space-y-1">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-6"
          >
            <span className="flex items-center gap-1.5 text-ink-secondary">
              {item.color ? (
                <span
                  className="size-2 shrink-0 rounded-[1px]"
                  style={{ backgroundColor: item.color }}
                />
              ) : null}
              {item.label}
            </span>
            <span className="font-mono text-[11.5px] font-medium text-ink">
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
