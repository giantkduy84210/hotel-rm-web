"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatDate, formatDateShort, formatNumber } from "@/lib/format";
import type { ForecastPoint } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function ForecastTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload as ForecastPoint | undefined;
  if (!point) return null;
  return (
    <ChartTooltip
      title={formatDate(point.date)}
      items={[{ label: "Forecast rooms", value: formatNumber(point.rooms, 1) }]}
    />
  );
}

/** Nightly forecast with an optional capacity reference line. */
export function ForecastChart({
  data,
  capacity,
}: {
  data: ForecastPoint[];
  capacity?: number;
}) {
  const chart = useChartTheme();

  return (
    <div className="h-[360px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chart.series[0]} stopOpacity={0.32} />
              <stop offset="100%" stopColor={chart.series[0]} stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v: string) => formatDateShort(v)}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={44}
          />
          <YAxis
            tickFormatter={(v: number) => formatNumber(v)}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<ForecastTooltip />} />
          {capacity ? (
            <ReferenceLine
              y={capacity}
              stroke={chart.series[2]}
              strokeDasharray="5 4"
              label={{
                value: `Capacity ${capacity}`,
                position: "insideTopRight",
                fill: chart.series[2],
                fontSize: 11,
              }}
            />
          ) : null}
          <Area
            type="monotone"
            dataKey="rooms"
            name="Forecast rooms"
            stroke={chart.series[0]}
            strokeWidth={2}
            fill="url(#forecastFill)"
            dot={false}
            activeDot={{ r: 3 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
