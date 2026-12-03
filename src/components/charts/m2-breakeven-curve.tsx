"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro } from "@/lib/format";
import type { M2CurvePoint } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function CurveTooltip({ active, payload, label }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const v = Number(payload[0].value);
  return (
    <ChartTooltip
      title={`${label} rooms`}
      items={[
        {
          label: "Minimum rate to accept",
          value: formatEuro(v, { decimals: 2 }),
          color: payload[0].color,
        },
      ]}
    />
  );
}

/**
 * Minimum acceptable group rate by group size. The horizontal line is the
 * rate on the table: where the curve sits below it, a block of that size is
 * worth taking; where it sits above, it is not.
 */
export function M2BreakevenCurve({
  points,
  offeredRate,
  rooms,
  breakeven,
}: {
  points: M2CurvePoint[];
  offeredRate: number;
  rooms: number;
  breakeven: number;
}) {
  const chart = useChartTheme();
  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 12, right: 16, left: 0, bottom: 18 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="rooms"
            type="number"
            domain={["dataMin", "dataMax"]}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            label={{
              value: "Rooms in the group",
              position: "insideBottom",
              offset: -10,
              fill: chart.axis,
              fontSize: 11,
            }}
          />
          <YAxis
            tickFormatter={(v: number) => formatEuro(v, { decimals: 0 })}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={52}
          />
          <Tooltip content={<CurveTooltip />} />
          <ReferenceLine
            y={offeredRate}
            stroke={chart.accent}
            strokeDasharray="5 4"
            label={{
              value: `Offered ${formatEuro(offeredRate, { decimals: 0 })}`,
              position: "insideTopRight",
              fill: chart.accent,
              fontSize: 11,
            }}
          />
          <Line
            type="monotone"
            dataKey="breakeven"
            stroke={chart.primary}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
          <ReferenceDot
            x={rooms}
            y={breakeven}
            r={6}
            fill={chart.primary}
            stroke={chart.surface}
            strokeWidth={2}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
