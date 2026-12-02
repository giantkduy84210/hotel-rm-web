"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatMonth } from "@/lib/format";
import type { MonthlyRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function MonthlyTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as MonthlyRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={formatMonth(row.month)}
      items={[
        { label: "Revenue", value: formatEuro(row.revenue) },
        { label: "ADR", value: formatEuro(row.adr, { decimals: 2 }) },
      ]}
    />
  );
}

/** Monthly revenue bars (primary blue) with the ADR line (amber) above them. */
export function MonthlyRevenueChart({ data }: { data: MonthlyRow[] }) {
  const chart = useChartTheme();

  return (
    <div className="h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid
            stroke={chart.grid}
            strokeDasharray="2 4"
            vertical={false}
          />
          <XAxis
            dataKey="month"
            tickFormatter={(v: string) => formatMonth(v)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={44}
          />
          <YAxis
            yAxisId="revenue"
            tickCount={4}
            tickFormatter={(v: number) => formatEuro(v, { compact: true })}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <YAxis
            yAxisId="adr"
            orientation="right"
            tickCount={4}
            tickFormatter={(v: number) => `€${v}`}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<MonthlyTooltip />} cursor={{ fill: chart.grid, opacity: 0.5 }} />
          <Legend
            iconType="square"
            iconSize={8}
            wrapperStyle={{
              fontSize: 11,
              paddingTop: 8,
              fontFamily: "var(--font-inter), sans-serif",
            }}
          />
          <Bar
            yAxisId="revenue"
            dataKey="revenue"
            name="Revenue"
            fill={chart.primary}
            radius={[1, 1, 0, 0]}
            maxBarSize={data.length === 1 ? 64 : 22}
          />
          <Line
            yAxisId="adr"
            type="monotone"
            dataKey="adr"
            name="ADR"
            stroke={chart.accent}
            strokeWidth={1.75}
            dot={
              data.length === 1
                ? { r: 3, fill: chart.accent, stroke: chart.surface, strokeWidth: 1.5 }
                : false
            }
            activeDot={{ r: 3, fill: chart.accent, stroke: chart.surface, strokeWidth: 1.5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
