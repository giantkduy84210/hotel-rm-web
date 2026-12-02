"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatNumber } from "@/lib/format";
import type { LeadTimeRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function LeadTimeTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as LeadTimeRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.segment}
      items={[
        { label: "Median lead time", value: `${formatNumber(row.median_lead_days)} days` },
        { label: "Bookings", value: formatNumber(row.bookings) },
      ]}
    />
  );
}

/**
 * Median booking lead time per market segment — horizontal bars,
 * group business picked out in amber, the rest in primary blue.
 */
export function LeadTimeChart({ data }: { data: LeadTimeRow[] }) {
  const chart = useChartTheme();
  const height = Math.max(260, 44 + data.length * 34);

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 78, left: 8, bottom: 0 }}
        >
          <CartesianGrid
            stroke={chart.grid}
            strokeDasharray="2 4"
            horizontal={false}
          />
          <XAxis
            type="number"
            tickCount={4}
            tickFormatter={(v: number) => `${v} ${v === 1 ? "day" : "days"}`}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="segment"
            width={112}
            tick={{ fill: chart.axis, fontSize: 10.5 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<LeadTimeTooltip />}
            cursor={{ fill: chart.grid, opacity: 0.5 }}
          />
          <Bar
            dataKey="median_lead_days"
            name="Median lead time (days)"
            radius={[0, 1, 1, 0]}
            maxBarSize={18}
          >
            <LabelList
              dataKey="median_lead_days"
              position="right"
              formatter={(v) =>
                v == null ? "" : `${v} ${Number(v) === 1 ? "day" : "days"}`
              }
              style={{ fill: chart.axis, fontSize: 10 }}
            />
            {data.map((row) => (
              <Cell
                key={row.segment}
                fill={
                  row.segment === "Groups" ? chart.accent : chart.primary
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
