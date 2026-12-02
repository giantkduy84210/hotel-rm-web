"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatNumber } from "@/lib/format";
import type { DayOfWeekRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

const WEEKEND = new Set(["Saturday", "Sunday"]);

function DayOfWeekTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as DayOfWeekRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.day}
      items={[{ label: "Avg rooms sold", value: formatNumber(row.avg_rooms, 1) }]}
    />
  );
}

/**
 * Average rooms sold by day of week — flat primary blue bars, weekend
 * days picked out in amber, the weekly average as a dashed line.
 */
export function DayOfWeekChart({ data }: { data: DayOfWeekRow[] }) {
  const chart = useChartTheme();
  const avg =
    data.length > 0
      ? data.reduce((acc, r) => acc + r.avg_rooms, 0) / data.length
      : null;
  const averageLine = chart.isDark ? "#cbd5e1" : "#1e293b";

  return (
    <div className="w-full">
      {avg != null ? (
        <div className="mb-1.5 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
          <span
            aria-hidden="true"
            className="inline-block w-5 border-t border-dashed"
            style={{ borderColor: averageLine }}
          />
          <span className="tabular-nums">
            Average {formatNumber(avg, 1)}
          </span>
        </div>
      ) : null}
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="day"
              tickFormatter={(v: string) => v.slice(0, 3)}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: chart.grid }}
            />
            <YAxis
              tickCount={4}
              tickFormatter={(v: number) => formatNumber(v)}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              content={<DayOfWeekTooltip />}
              cursor={{ fill: chart.grid, opacity: 0.5 }}
            />
            {avg != null ? (
              <ReferenceLine
                y={avg}
                stroke={averageLine}
                strokeDasharray="5 4"
              />
            ) : null}
            <Bar
              dataKey="avg_rooms"
              name="Avg rooms sold"
              radius={[1, 1, 0, 0]}
              maxBarSize={36}
            >
              {data.map((row) => (
                <Cell
                  key={row.day}
                  fill={WEEKEND.has(row.day) ? chart.accent : chart.primary}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
