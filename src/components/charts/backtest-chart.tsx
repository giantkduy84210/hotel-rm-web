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
import { formatNumber, methodLabel } from "@/lib/format";
import type { BacktestMetric } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

type MetricKey = "MAE" | "RMSE" | "sigma_pooled";

const METRICS: { key: MetricKey; label: string }[] = [
  { key: "MAE", label: "MAE" },
  { key: "RMSE", label: "RMSE" },
  { key: "sigma_pooled", label: "Error spread" },
];

function BacktestTooltip({ active, payload, label }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const items = payload
    .filter((p) => typeof p.value === "number")
    .map((p) => ({
      label: methodLabel(String(p.dataKey)),
      value: `${formatNumber(p.value as number, 2)} rooms`,
      color: p.color,
    }));
  if (items.length === 0) return null;
  return <ChartTooltip title={`${label} (rooms)`} items={items} />;
}

/**
 * Backtest error profile — one line per method across the three
 * room-scaled metrics. WAPE is scale-free and gets its own table below.
 */
export function BacktestChart({
  data,
  winner,
}: {
  data: BacktestMetric[];
  winner?: string;
}) {
  const chart = useChartTheme();
  const rows = METRICS.map((metric) => {
    const row: Record<string, string | number> = { metric: metric.label };
    for (const r of data) row[r.method] = r[metric.key];
    return row;
  });
  const max = Math.max(
    1,
    ...data.flatMap((r) => [r.MAE, r.RMSE, r.sigma_pooled]),
  );
  const yMax = Math.ceil((max + 1) / 5) * 5;
  const yTicks = Array.from(
    { length: Math.floor(yMax / 10) + 1 },
    (_, i) => i * 10,
  );

  const colorFor = (method: string, rank: number) => {
    if (method === winner) return chart.primary;
    const others = [chart.accent, chart.neutral];
    return others[rank % others.length];
  };

  const ordered = [...data].sort((a, b) =>
    a.method === winner ? 1 : b.method === winner ? -1 : 0,
  );

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-4 pb-2 text-xs text-muted-foreground">
        {data.map((row, i) => {
          const color = colorFor(row.method, i);
          const isWinner = row.method === winner;
          return (
            <span key={row.method} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-4 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className={isWinner ? "font-medium text-foreground" : undefined}>
                {methodLabel(row.method)}
              </span>
              {isWinner ? (
                <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  BEST
                </span>
              ) : null}
            </span>
          );
        })}
      </div>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={rows}
            margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
          >
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="metric"
              tick={{ fill: chart.axis, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: chart.grid }}
            />
            <YAxis
              domain={[0, yMax]}
              ticks={yTicks}
              tickFormatter={(v: number) => formatNumber(v)}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip content={<BacktestTooltip />} />
            {ordered.map((row) => {
              const rank = data.findIndex((r) => r.method === row.method);
              const color = colorFor(row.method, rank);
              const isWinner = row.method === winner;
              return (
                <Line
                  key={row.method}
                  type="monotone"
                  dataKey={row.method}
                  name={methodLabel(row.method)}
                  stroke={color}
                  strokeWidth={isWinner ? 2.5 : 1.75}
                  dot={{ r: 3, fill: color, stroke: chart.surface, strokeWidth: 1.5 }}
                  activeDot={{ r: 4, fill: color, stroke: chart.surface, strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
