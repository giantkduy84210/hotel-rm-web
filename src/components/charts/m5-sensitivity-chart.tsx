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
  { key: "elasticity", label: "Guest price sensitivity" },
  { key: "occupancy", label: "Today's occupancy" },
  { key: "baseline_adr", label: "Today's average rate" },
  { key: "target", label: "Revenue target" },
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
      title={`Assumptions at ${Number(label) > 0 ? "+" : ""}${label}%`}
      items={items}
    />
  );
}

/** Required ADR as each input parameter moves −20% … +20% (0 = base). */
export function M5SensitivityChart({
  sensitivity,
  base,
  shockPct = 20,
}: {
  sensitivity: M5Sensitivity;
  base: number;
  /** Current tornado slice — marked as two vertical guides. */
  shockPct?: number;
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
          <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="pct"
            type="number"
            domain={[-20, 20]}
            ticks={LEVELS}
            tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v}%`}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          <YAxis
            scale="log"
            domain={["auto", "auto"]}
            allowDataOverflow
            tickCount={4}
            tickFormatter={(v: number) => formatEuro(v, { decimals: 0 })}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={52}
          />
          <Tooltip content={<SensitivityTooltip />} />
          <ReferenceLine x={0} stroke={chart.neutral} strokeDasharray="4 4" />
          <ReferenceLine
            x={-shockPct}
            stroke={chart.neutral}
            strokeDasharray="2 4"
          />
          <ReferenceLine
            x={shockPct}
            stroke={chart.neutral}
            strokeDasharray="2 4"
          />
          <Legend
            iconType="square"
            iconSize={8}
            wrapperStyle={{
              fontSize: 11,
              paddingTop: 8,
              fontFamily: "var(--font-inter), sans-serif",
            }}
          />
          {SERIES.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={chart.series[i % chart.series.length]}
              strokeWidth={1.75}
              dot={{ r: 2.5, fill: chart.series[i % chart.series.length], strokeWidth: 0 }}
              activeDot={{ r: 3.5, stroke: chart.surface, strokeWidth: 1.5 }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
