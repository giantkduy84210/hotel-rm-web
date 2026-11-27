"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  ReferenceLine,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatDate, formatNumber, formatPercent, isoToDate } from "@/lib/format";
import { SEASONS, seasonOfDate, type Season } from "@/lib/seasons";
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

const monthYearFmt = new Intl.DateTimeFormat("en", {
  month: "short",
  year: "2-digit",
});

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

/** Daily occupancy over time, one colored series per season. */
export function OccupancyScatterChart({ data }: { data: OccupancyRow[] }) {
  const chart = useChartTheme();

  const bySeason = useMemo(() => {
    const out: Record<Season, ScatterPoint[]> = {
      High: [],
      Shoulder: [],
      Low: [],
    };
    for (const row of data) {
      if (!row.date || row.capacity <= 0) continue;
      out[seasonOfDate(row.date)].push({
        t: (isoToDate(row.date) ?? new Date(0)).getTime(),
        occupancy: (row.rooms / row.capacity) * 100,
        date: row.date.slice(0, 10),
        rooms: row.rooms,
        capacity: row.capacity,
      });
    }
    return out;
  }, [data]);

  const avg =
    data.length > 0
      ? data.reduce(
          (acc, r) => acc + (r.capacity > 0 ? (r.rooms / r.capacity) * 100 : 0),
          0,
        ) / data.length
      : null;

  return (
    <div className="h-[320px] w-full">
      <ResponsiveContainerWrapper>
        <ScatterChart margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="t"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v: number) => monthYearFmt.format(new Date(v))}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={48}
          />
          <YAxis
            type="number"
            dataKey="occupancy"
            domain={[0, 100]}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<OccupancyTooltip />} />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
          {avg != null ? (
            <ReferenceLine
              y={avg}
              stroke={chart.axis}
              strokeDasharray="5 4"
              label={{
                value: `avg ${avg.toFixed(0)}%`,
                position: "insideTopRight",
                fill: chart.axis,
                fontSize: 11,
              }}
            />
          ) : null}
          {SEASONS.map((season) => (
            <Scatter
              key={season}
              name={season}
              data={bySeason[season]}
              fill={chart.seasons[season]}
              fillOpacity={0.6}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainerWrapper>
    </div>
  );
}

import { ResponsiveContainer } from "recharts";

function ResponsiveContainerWrapper({ children }: { children: React.ReactElement }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      {children}
    </ResponsiveContainer>
  );
}
