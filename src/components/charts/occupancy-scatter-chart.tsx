"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatDate, formatNumber, formatPercent, isoToDate } from "@/lib/format";
import { monthShortLabel } from "@/lib/months";
import type { OccupancyRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface ScatterPoint {
  t: number;
  occupancy: number;
  date: string;
  rooms: number;
  capacity: number;
}

function OccupancyTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload as ScatterPoint | undefined;
  if (!point) return null;
  return (
    <ChartTooltip
      title={formatDate(point.date)}
      items={[
        { label: "Occupancy", value: formatPercent(point.occupancy) },
        { label: "Rooms sold", value: formatNumber(point.rooms) },
        { label: "Capacity", value: formatNumber(point.capacity) },
      ]}
    />
  );
}

/**
 * Daily occupancy for ONE calendar year — one small ink-dot series over a
 * January-to-December axis, the year's average as a dashed line. Years are
 * switched outside the chart, so each view stays readable and comparable.
 */
export function OccupancyScatterChart({
  data,
  year,
}: {
  data: OccupancyRow[];
  year: number;
}) {
  const chart = useChartTheme();

  const { points, avg } = useMemo(() => {
    const out: ScatterPoint[] = [];
    let rooms = 0;
    let capacity = 0;
    for (const row of data) {
      if (!row.date || row.capacity <= 0) continue;
      if (row.date.slice(0, 4) !== String(year)) continue;
      const d = isoToDate(row.date);
      if (!d) continue;
      out.push({
        t: d.getTime(),
        occupancy: (row.rooms / row.capacity) * 100,
        date: row.date.slice(0, 10),
        rooms: row.rooms,
        capacity: row.capacity,
      });
      rooms += row.rooms;
      capacity += row.capacity;
    }
    return {
      points: out,
      avg: capacity > 0 ? (100 * rooms) / capacity : null,
    };
  }, [data, year]);

  const yearStart = new Date(year, 0, 1).getTime();
  const yearEnd = new Date(year, 11, 31).getTime();
  const monthTicks = Array.from({ length: 12 }, (_, i) =>
    new Date(year, i, 1).getTime(),
  );

  /* Above-average days are the story: amber dots over the dark dashed
     average; the rest stay blue. */
  const above = avg == null ? [] : points.filter((p) => p.occupancy > avg);
  const rest = avg == null ? points : points.filter((p) => p.occupancy <= avg);
  const averageLine = chart.isDark ? "#cbd5e1" : "#1e293b";

  return (
    <div key={year} className="w-full animate-in fade-in duration-500">
      {avg != null ? (
        <div className="mb-1.5 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
          <span
            aria-hidden="true"
            className="inline-block w-5 border-t border-dashed"
            style={{ borderColor: averageLine }}
          />
          <span className="tabular-nums">
            Average {formatPercent(avg, 0)}
          </span>
        </div>
      ) : null}
      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              type="number"
              dataKey="t"
              scale="time"
              domain={[yearStart, yearEnd]}
              ticks={monthTicks}
              tickFormatter={(v: number) => {
                const d = new Date(v);
                return monthShortLabel(d.getMonth() + 1);
              }}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: chart.grid }}
              interval={0}
            />
            <YAxis
              type="number"
              dataKey="occupancy"
              domain={[0, 100]}
              ticks={[0, 50, 100]}
              tickFormatter={(v: number) => `${v}%`}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              content={<OccupancyTooltip />}
              cursor={{ stroke: chart.axis, strokeDasharray: "3 3" }}
            />
            {avg != null ? (
              <ReferenceLine
                y={avg}
                stroke={averageLine}
                strokeDasharray="5 4"
              />
            ) : null}
            <Scatter
              name="Daily occupancy"
              data={rest}
              fill={chart.primary}
              fillOpacity={0.6}
              animationDuration={900}
            />
            {above.length > 0 ? (
              <Scatter
                name="Above average"
                data={above}
                fill={chart.accent}
                fillOpacity={0.9}
                animationDuration={1200}
              />
            ) : null}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
