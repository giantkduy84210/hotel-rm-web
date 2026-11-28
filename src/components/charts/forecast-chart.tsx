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

/**
 * Nightly forecast — a primary blue line with a flat low-opacity fill (never a
 * gradient) and the capacity line in dashed amber.
 */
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
          <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v: string) => formatDateShort(v)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={44}
          />
          <YAxis
            tickCount={4}
            tickFormatter={(v: number) => formatNumber(v)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<ForecastTooltip />} />
          {capacity ? (
            <ReferenceLine
              y={capacity}
              stroke={chart.accent}
              strokeDasharray="5 4"
              label={{
                value: `Capacity ${capacity}`,
                position: "insideTopRight",
                fill: chart.accent,
                fontSize: 10,
              }}
            />
          ) : null}
          <Area
            type="monotone"
            dataKey="rooms"
            name="Forecast rooms"
            stroke={chart.primary}
            strokeWidth={2}
            fill={chart.primary}
            fillOpacity={0.07}
            dot={false}
            activeDot={{ r: 3, fill: chart.accent, stroke: chart.surface, strokeWidth: 1.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
