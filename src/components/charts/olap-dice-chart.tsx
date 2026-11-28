"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatMonth } from "@/lib/format";
import type { DiceCell } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface DiceRecord extends Record<string, string | number | null> {
  month: string;
}

function DiceChartTooltip({
  active,
  payload,
  label,
}: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const month = typeof label === "string" ? label : String(label ?? "");
  const items = payload
    .filter((entry) => entry.value != null && entry.dataKey != null)
    .map((entry) => ({
      label: String(entry.name ?? entry.dataKey ?? ""),
      value: formatEuro(Number(entry.value)),
      color: entry.color,
    }));
  if (items.length === 0) return null;
  return <ChartTooltip title={formatMonth(month)} items={items} />;
}

/**
 * Dice — revenue per month of the selected hotel × season × year, split
 * by room type in the muted ramp. Companion to the heat-map cross-tab.
 */
export function OlapDiceChart({
  cells,
  months,
  roomTypes,
}: {
  cells: DiceCell[];
  months: string[];
  roomTypes: string[];
}) {
  const chart = useChartTheme();

  const data: DiceRecord[] = months.map((month) => {
    const record: DiceRecord = { month };
    for (const roomType of roomTypes) {
      record[roomType] =
        cells.find((c) => c.month === month && c.room_type === roomType)
          ?.revenue ?? null;
    }
    return record;
  });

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
            dataKey="month"
            tickFormatter={(v: string) => formatMonth(v)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={12}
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
            content={<DiceChartTooltip />}
          />
          <Legend
            iconType="square"
            iconSize={8}
            wrapperStyle={{
              fontSize: 11,
              paddingTop: 8,
              fontFamily: "var(--font-plex-mono), monospace",
            }}
          />
          {roomTypes.map((roomType, i) => (
            <Bar
              key={roomType}
              dataKey={roomType}
              name={`Type ${roomType}`}
              stackId="revenue"
              fill={chart.series[i % chart.series.length]}
              maxBarSize={56}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
