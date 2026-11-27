"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro } from "@/lib/format";
import type { M5Sensitivity } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

const SERIES: {
  key: keyof M5Sensitivity;
  label: string;
}[] = [
  { key: "elasticity", label: "Elasticity e" },
  { key: "occupancy", label: "Baseline occupancy" },
  { key: "baseline_adr", label: "Baseline ADR" },
  { key: "target", label: "Target RevPAR" },
];

const LEVELS = [-20, -10, -5, 0, 5, 10, 20];

function SensitivityTooltip({
  active,
  payload,
  label,
}: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const items = payload
    .filter((p) => typeof p.value === "number")
    .map((p) => ({
      label: String(p.name ?? ""),
      value: formatEuro(Number(p.value), { decimals: 2 }),
      color: p.color,
    }));
  if (items.length === 0) return null;
  return (
    <ChartTooltip
      title={`Parameter level ${Number(label) > 0 ? "+" : ""}${label}%`}
      items={items}
    />
  );
}

/** Required ADR as each input parameter moves −20% … +20% (0 = base). */
export function M5SensitivityChart({
  sensitivity,
  base,
}: {
  sensitivity: M5Sensitivity;
  base: number;
}) {
  const chart = useChartTheme();

  const data = useMemo(() => {
    return LEVELS.map((pct) => {
      const row: Record<string, number | null> = { pct };
      for (const s of SERIES) {
        if (pct === 0) {
          row[s.key] = base;
        } else {
          const point = sensitivity[s.key].find((p) => p.pct === pct);
          row[s.key] = point ? point.adr : null;
        }
      }
      return row;
    });
  }, [sensitivity, base]);

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="pct"
            type="number"
            domain={[-20, 20]}
            ticks={LEVELS}
            tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v}%`}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          <YAxis
            tickFormatter={(v: number) => formatEuro(v, { decimals: 0 })}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={52}
          />
          <Tooltip content={<SensitivityTooltip />} />
          <ReferenceLine x={0} stroke={chart.axis} strokeDasharray="4 4" />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
          {SERIES.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={chart.series[i % chart.series.length]}
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
