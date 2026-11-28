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
 * Average rooms sold by day of week — flat viridian ink bars, weekend
 * days picked out in brass, the weekly average as a dashed hairline.
 */
export function DayOfWeekChart({ data }: { data: DayOfWeekRow[] }) {
  const chart = useChartTheme();
  const avg =
    data.length > 0
      ? data.reduce((acc, r) => acc + r.avg_rooms, 0) / data.length
      : null;

  return (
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
              stroke={chart.neutral}
              strokeDasharray="5 4"
              label={{
                value: `avg ${formatNumber(avg, 1)}`,
                position: "insideTopRight",
                fill: chart.neutral,
                fontSize: 10,
              }}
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
                fill={WEEKEND.has(row.day) ? chart.brass : chart.viridian}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
