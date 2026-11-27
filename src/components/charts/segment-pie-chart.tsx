"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatPercent } from "@/lib/format";
import type { SegmentRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function SegmentTooltip({
  active,
  payload,
  total,
}: RechartsTooltipProps & { total: number }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as SegmentRow | undefined;
  if (!row) return null;
  const share = total > 0 && row.revenue != null ? (row.revenue / total) * 100 : null;
  return (
    <ChartTooltip
      title={row.segment}
      items={[
        { label: "Revenue", value: formatEuro(row.revenue) },
        ...(share != null
          ? [{ label: "Share", value: formatPercent(share) }]
          : []),
      ]}
    />
  );
}

/** Donut of revenue by market segment, with a share table underneath. */
export function SegmentPieChart({ data }: { data: SegmentRow[] }) {
  const chart = useChartTheme();
  const total = data.reduce((acc, r) => acc + (r.revenue ?? 0), 0);

  return (
    <div className="flex h-full w-full flex-col gap-3">
      <div className="min-h-[220px] flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<SegmentTooltip total={total} />} />
            <Pie
              data={data}
              dataKey="revenue"
              nameKey="segment"
              innerRadius="58%"
              outerRadius="86%"
              paddingAngle={2}
              minAngle={2}
              strokeWidth={0}
            >
              {data.map((_, i) => (
                <Cell
                  key={i}
                  fill={chart.series[i % chart.series.length]}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5">
        {data.map((row, i) => {
          const share =
            total > 0 && row.revenue != null ? (row.revenue / total) * 100 : null;
          return (
            <li
              key={row.segment}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-[2px]"
                  style={{
                    backgroundColor: chart.series[i % chart.series.length],
                  }}
                />
                <span className="truncate text-muted-foreground">{row.segment}</span>
              </span>
              <span className="shrink-0 tabular-nums">
                <span className="font-medium text-foreground">
                  {formatEuro(row.revenue, { compact: true })}
                </span>
                <span className="ml-2 text-muted-foreground">
                  {share != null ? formatPercent(share, 0) : "—"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
