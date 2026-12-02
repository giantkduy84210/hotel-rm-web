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
import { formatNumber, formatPercent } from "@/lib/format";
import { segmentColor } from "@/lib/segment-colors";
import type { RoomsBySegmentRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function RoomsTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as RoomsBySegmentRow | undefined;
  if (!row) return null;
  const keptShare =
    row.rooms_booked > 0 ? (100 * row.rooms_kept) / row.rooms_booked : null;
  return (
    <ChartTooltip
      title={row.segment}
      items={[
        {
          label: "Room-nights booked",
          value: formatNumber(row.rooms_booked),
        },
        {
          label: "Kept",
          value:
            keptShare == null
              ? formatNumber(row.rooms_kept)
              : `${formatNumber(row.rooms_kept)} (${formatPercent(keptShare, 0)})`,
        },
      ]}
    />
  );
}

/**
 * Room-nights booked per market segment, cancellations included — the
 * "who books" half of the card. Horizontal bars, same semantic palette
 * as the revenue donut.
 */
export function RoomsBySegmentChart({ data }: { data: RoomsBySegmentRow[] }) {
  const chart = useChartTheme();
  const height = Math.max(260, 44 + data.length * 34);

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 48, left: 8, bottom: 0 }}
        >
          <CartesianGrid
            stroke={chart.grid}
            strokeDasharray="2 4"
            horizontal={false}
          />
          <XAxis
            type="number"
            tickCount={4}
            tickFormatter={(v: number) => compact.format(v)}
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
            content={<RoomsTooltip />}
            cursor={{ fill: chart.grid, opacity: 0.5 }}
          />
          <Bar
            dataKey="rooms_booked"
            name="Room-nights booked"
            radius={[0, 1, 1, 0]}
            maxBarSize={18}
          >
            <LabelList
              dataKey="rooms_booked"
              position="right"
              formatter={(v) =>
                v == null ? "" : compact.format(Number(v))
              }
              style={{ fill: chart.axis, fontSize: 10 }}
            />
            {data.map((row, i) => (
              <Cell
                key={row.segment}
                fill={segmentColor(row.segment, chart, i)}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
