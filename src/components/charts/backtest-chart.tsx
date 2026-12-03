"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { cn } from "cn";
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
 * Backtest error profile — grouped bars: for each room-scaled metric, one bar
 * per method (shorter is better). WAPE is scale-free and gets its own table below.
 */
export function BacktestChart({
  data,
  winner,
}: {
  data: BacktestMetric[];
  winner?: string;
}) {
  const chart = useChartTheme();
  const [focus, setFocus] = useState<string | null>(null);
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
      <div className="flex flex-wrap items-center gap-2 pb-2" onMouseLeave={() => setFocus(null)}>
        {data.map((row, i) => {
          const color = colorFor(row.method, i);
          const isWinner = row.method === winner;
          return (
            <button
              key={row.method}
              type="button"
              onMouseEnter={() => setFocus(row.method)}
              onFocus={() => setFocus(row.method)}
              onBlur={() => setFocus(null)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all active:scale-95",
                focus === row.method ? "border-primary/50 bg-muted shadow-sm" : "border-transparent bg-muted/60",
                focus != null && focus !== row.method && "opacity-50",
              )}
            >
              <span
                aria-hidden="true"
                className="inline-block size-2.5 rounded-sm"
                style={{ backgroundColor: color }}
              />
              <span className={isWinner ? "font-medium text-foreground" : "text-muted-foreground"}>
                {methodLabel(row.method)}
              </span>
              {isWinner ? (
                <span className="rounded-full border border-amber-400/60 px-1.5 py-px text-[9px] font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-300">
                  Best
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            barCategoryGap="22%"
            barGap={3}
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
            <Tooltip
              content={<BacktestTooltip />}
              cursor={{ fill: chart.grid, fillOpacity: 0.35 }}
            />
            {ordered.map((row) => {
              const rank = data.findIndex((r) => r.method === row.method);
              const color = colorFor(row.method, rank);
              return (
                <Bar
                  key={row.method}
                  dataKey={row.method}
                  name={methodLabel(row.method)}
                  fill={color}
                  fillOpacity={focus == null || focus === row.method ? 1 : 0.25}
                  style={{ transition: "fill-opacity .2s" }}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                  animationDuration={900}
                />
              );
            })}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
