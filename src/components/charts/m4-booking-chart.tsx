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
import { ChartTooltip, type RechartsTooltipProps } from "@/components/charts/chart-tooltip";

interface Row {
  name: string;
  value: number;
  kind: "capacity" | "limit" | "arrivals";
}

function BookingTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as Row | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.name}
      items={[{ label: "Rooms", value: formatNumber(row.value) }]}
    />
  );
}

/** Capacity vs optimal booking limit vs expected arrivals. */
export function M4BookingChart({
  capacity,
  bStar,
  expectedArrivals,
}: {
  capacity: number;
  bStar: number;
  expectedArrivals: number;
}) {
  const chart = useChartTheme();

  const data: Row[] = [
    { name: "Physical capacity (C)", value: capacity, kind: "capacity" },
    { name: "Booking limit (B*)", value: bStar, kind: "limit" },
    { name: `Expected arrivals (B* x p)`, value: expectedArrivals, kind: "arrivals" },
  ];

  const colorOf = (kind: Row["kind"]) =>
    kind === "capacity"
      ? chart.series[5]
      : kind === "limit"
        ? chart.series[0]
        : chart.series[3];

  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          <YAxis
            tickFormatter={(v: number) => formatNumber(v)}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<BookingTooltip />} cursor={{ fill: chart.grid, opacity: 0.35 }} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={72}>
            <LabelList
              dataKey="value"
              position="top"
              formatter={(v) => formatNumber(Number(v))}
              style={{ fill: chart.axis, fontSize: 12 }}
            />
            {data.map((row) => (
              <Cell key={row.name} fill={colorOf(row.kind)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
