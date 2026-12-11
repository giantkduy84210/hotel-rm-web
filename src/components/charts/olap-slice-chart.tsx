"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatMonth, formatNumber } from "@/lib/format";
import {
  formatMeasureCompact,
  formatMeasureValue,
  olapMeasureLabel,
} from "@/lib/olap";
import type { OlapMeasure, SliceRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

const DATA_KEY: Record<OlapMeasure, "revenue" | "room_nights" | "adr"> = {
  revenue: "revenue",
  nights: "room_nights",
  adr: "adr",
  revpar: "adr",
};

function SliceTooltip({
  active,
  payload,
  measure,
}: RechartsTooltipProps & { measure: OlapMeasure }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as SliceRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={formatMonth(row.month)}
      items={[
        {
          label: olapMeasureLabel(measure),
          value: formatMeasureValue(row[DATA_KEY[measure]], measure),
        },
        { label: "Rooms sold", value: formatNumber(row.room_nights) },
        { label: "Revenue", value: formatEuro(row.revenue) },
        { label: "Average rate", value: formatEuro(row.adr, { decimals: 2 }) },
      ]}
    />
  );
}

/** Slice — the selected measure for one segment across the calendar. */
export function OlapSliceChart({
  data,
  measure,
}: {
  data: SliceRow[];
  measure: OlapMeasure;
}) {
  const chart = useChartTheme();

  return (
    <div className="h-[320px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
            minTickGap={22}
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
            content={<SliceTooltip measure={measure} />}
            cursor={{ stroke: chart.grid }}
          />
          <Line
            type="monotone"
            dataKey={DATA_KEY[measure]}
            name={olapMeasureLabel(measure)}
            stroke={chart.primary}
            strokeWidth={2}
            dot={{ r: 2.5, fill: chart.primary, strokeWidth: 0 }}
            activeDot={{ r: 4, fill: chart.accent, stroke: chart.surface, strokeWidth: 1.5 }}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
