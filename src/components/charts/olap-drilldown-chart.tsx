"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatNumber } from "@/lib/format";
import type { DrilldownRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function DrilldownTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as DrilldownRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.segment}
      items={[
        { label: "Revenue", value: formatEuro(row.revenue) },
        { label: "Rooms sold", value: formatNumber(row.room_nights) },
        { label: "Average rate", value: formatEuro(row.adr, { decimals: 2 }) },
      ]}
    />
  );
}

/** Drill-down — one month's revenue split by market segment, flat primary blue. */
export function OlapDrilldownChart({ data }: { data: DrilldownRow[] }) {
  const chart = useChartTheme();

  return (
    <div className="h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid
            stroke={chart.grid}
            strokeDasharray="2 4"
            vertical={false}
          />
          <XAxis
            dataKey="segment"
            interval={0}
            angle={-22}
            textAnchor="end"
            height={62}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          <YAxis
            tickCount={4}
            tickFormatter={(v: number) => formatEuro(v, { compact: true })}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <Tooltip
            cursor={{ fill: chart.grid, opacity: 0.5 }}
            content={<DrilldownTooltip />}
          />
          <Bar
            dataKey="revenue"
            name="Revenue"
            fill={chart.primary}
            radius={[1, 1, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
