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

/** Monthly revenue bars with the ADR line on a secondary axis. */
export function MonthlyRevenueChart({ data }: { data: MonthlyRow[] }) {
  const chart = useChartTheme();

  return (
    <div className="h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="month"
            tickFormatter={(v: string) => formatMonth(v)}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={30}
          />
          <YAxis
            yAxisId="revenue"
            tickFormatter={(v: number) => formatEuro(v, { compact: true })}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <YAxis
            yAxisId="adr"
            orientation="right"
            tickFormatter={(v: number) => `€${v}`}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<MonthlyTooltip />} cursor={{ fill: chart.grid, opacity: 0.35 }} />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
          <Bar
            yAxisId="revenue"
            dataKey="revenue"
            name="Revenue"
            fill={chart.series[0]}
            radius={[3, 3, 0, 0]}
            maxBarSize={26}
          />
          <Line
            yAxisId="adr"
            type="monotone"
            dataKey="adr"
            name="ADR"
            stroke={chart.series[2]}
            strokeWidth={2}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
