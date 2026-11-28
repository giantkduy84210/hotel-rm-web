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
import {
  formatMeasureCompact,
  formatMeasureValue,
  formatPeriod,
  olapMeasureLabel,
} from "@/lib/olap";
import type { OlapMeasure, RollupRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function RollupTooltip({
  active,
  payload,
  measure,
}: RechartsTooltipProps & { measure: OlapMeasure }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as RollupRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={formatPeriod(row.period)}
      items={[
        {
          label: olapMeasureLabel(measure),
          value: formatMeasureValue(row.value, measure),
          color: undefined,
        },
      ]}
    />
  );
}

/** Roll-up — one flat primary blue bar per period at the selected level. */
export function OlapRollupChart({
  data,
  measure,
}: {
  data: RollupRow[];
  measure: OlapMeasure;
}) {
  const chart = useChartTheme();

  return (
    <div className="h-[360px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid
            stroke={chart.grid}
            strokeDasharray="2 4"
            vertical={false}
          />
          <XAxis
            dataKey="period"
            tickFormatter={(v: string) => formatPeriod(v)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={16}
          />
          <YAxis
            tickCount={4}
            tickFormatter={(v: number) => formatMeasureCompact(v, measure)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <Tooltip
            cursor={{ fill: chart.grid, opacity: 0.5 }}
            content={<RollupTooltip measure={measure} />}
          />
          <Bar
            dataKey="value"
            name={olapMeasureLabel(measure)}
            fill={chart.primary}
            radius={[1, 1, 0, 0]}
            maxBarSize={26}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
