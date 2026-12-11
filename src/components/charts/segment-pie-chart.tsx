"use client";

import { segmentLabel } from "@/lib/format";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { cn } from "cn";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatPercent } from "@/lib/format";
import { segmentColor } from "@/lib/segment-colors";
import type { SegmentRow } from "@/lib/types";

/**
 * Revenue by market segment — a donut in the muted categorical ramp.
 * Hovering a slice or a row lights that segment and dims the others; the
 * centre names it. The rows carry the same figures as before, with a thin
 * share bar behind each.
 */
export function SegmentPieChart({ data }: { data: SegmentRow[] }) {
  const chart = useChartTheme();
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((acc, r) => acc + (r.revenue ?? 0), 0);
  const share = (row: SegmentRow) =>
    total > 0 && row.revenue != null ? (row.revenue / total) * 100 : null;
  const cur = hover != null ? data[hover] : null;
  const curShare = cur ? share(cur) : null;

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="relative h-[200px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="revenue"
              nameKey="segment"
              innerRadius="62%"
              outerRadius="90%"
              paddingAngle={2}
              cornerRadius={4}
              minAngle={2}
              stroke={chart.surface}
              strokeWidth={1}
              animationDuration={900}
              onMouseEnter={(_, i) => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {data.map((row, i) => (
                <Cell
                  key={row.segment}
                  fill={segmentColor(row.segment, chart, i)}
                  fillOpacity={hover == null || hover === i ? 1 : 0.3}
                  style={{ transition: "fill-opacity .2s", cursor: "pointer", outline: "none" }}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            key={hover ?? "none"}
            className="animate-in fade-in zoom-in-90 duration-200"
          >
            <span className="block text-[22px] font-semibold tabular-nums text-foreground">
              {curShare != null
                ? cur?.segment === "Other" && curShare < 1
                  ? "<1%"
                  : formatPercent(curShare, 0)
                : ""}
            </span>
            <span className="block max-w-[90px] truncate text-[11px] text-muted-foreground">
              {cur ? segmentLabel(cur.segment) : "Revenue"}
            </span>
          </span>
        </div>
      </div>
      <ul className="space-y-1" onMouseLeave={() => setHover(null)}>
        {data.map((row, i) => {
          const pct = share(row);
          const color = segmentColor(row.segment, chart, i);
          return (
            <li
              key={row.segment}
              onMouseEnter={() => setHover(i)}
              style={{ animationDelay: `${i * 60}ms`, animationFillMode: "backwards" }}
              className={cn(
                "relative flex cursor-default items-center justify-between gap-2 overflow-hidden rounded-md px-2 py-1 text-[12px] transition-all duration-200 animate-in fade-in slide-in-from-right-2",
                hover === i ? "translate-x-0.5 bg-muted" : hover != null ? "opacity-50" : "",
              )}
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 opacity-15 transition-[width] duration-700"
                style={{ width: `${pct ?? 0}%`, backgroundColor: color }}
              />
              <span className="relative flex min-w-0 items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-full transition-transform duration-200"
                  style={{
                    backgroundColor: color,
                    transform: hover === i ? "scale(1.5)" : "scale(1)",
                  }}
                />
                <span className="truncate text-muted-foreground">{segmentLabel(row.segment)}</span>
              </span>
              <span className="relative shrink-0 tabular-nums">
                <span className="font-medium text-foreground">
                  {formatEuro(row.revenue, { compact: true })}
                </span>
                <span className="ml-2 text-muted-foreground">
                  {pct != null
                    ? row.segment === "Other" && pct > 0 && pct < 1
                      ? "<1%"
                      : formatPercent(pct, 0)
                    : "—"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
