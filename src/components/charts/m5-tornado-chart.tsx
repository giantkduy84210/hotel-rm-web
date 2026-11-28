"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro } from "@/lib/format";
import type { M5TornadoRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface TornadoRow extends M5TornadoRow {
  label: string;
  offset: number;
  lowSpan: number;
  highSpan: number;
}

/* Plain-words labels for the backend's parameter names. */
const PARAMETER_LABELS: Record<string, string> = {
  "elasticity e": "Guest price sensitivity",
  "occupancy occ_0": "Today's occupancy",
  "baseline ADR_0": "Today's average rate",
  target: "Revenue target",
};

function parameterLabel(parameter: string): string {
  return PARAMETER_LABELS[parameter] ?? parameter;
}

function TornadoTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as TornadoRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.label}
      items={[
        { label: "Base", value: formatEuro(row.base, { decimals: 2 }) },
        {
          label: "At −20%",
          value: row.low != null ? formatEuro(row.low, { decimals: 2 }) : "not reachable",
        },
        {
          label: "At +20%",
          value: row.high != null ? formatEuro(row.high, { decimals: 2 }) : "not reachable",
        },
      ]}
    />
  );
}

/**
 * Classic tornado — the required ADR at −20% (neutral) and +20% (amber)
 * of each input, anchored on the dashed base line.
 */
export function M5TornadoChart({ tornado }: { tornado: M5TornadoRow[] }) {
  const chart = useChartTheme();

  const { data, domain, base } = useMemo(() => {
    const finiteLows = tornado
      .filter((r) => r.low != null)
      .map((r) => r.low as number);
    const finiteHighs = tornado
      .filter((r) => r.high != null)
      .map((r) => r.high as number);
    const baseValue = tornado[0]?.base ?? 0;
    const lo = Math.min(...finiteLows, baseValue);
    const hi = Math.max(...finiteHighs, baseValue);
    const rows: TornadoRow[] = tornado.map((r) => {
      const low = r.low ?? r.base;
      const high = r.high ?? r.base;
      return {
        ...r,
        label: parameterLabel(r.parameter),
        offset: low - lo,
        lowSpan: r.base - low,
        highSpan: high - r.base,
      };
    });
    return {
      data: rows,
      domain: [lo, hi] as [number, number],
      base: baseValue,
    };
  }, [tornado]);

  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-[13px] text-muted-foreground">
        No tornado data available.
      </p>
    );
  }

  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
        >
          <CartesianGrid
            stroke={chart.grid}
            strokeDasharray="2 4"
            horizontal={false}
          />
          <XAxis
            type="number"
            domain={domain}
            tickCount={5}
            tickFormatter={(v: number) => formatEuro(v, { decimals: 0 })}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          {/* Wide enough for the longest plain-words label ("Guest price
              sensitivity") to sit on one line instead of wrapping — recharts
              measures with its default theme font (larger than the 10.5px
              tick font), so the column needs headroom above the rendered
              text width. */}
          <YAxis
            type="category"
            dataKey="label"
            width={180}
            tick={{ fill: chart.axis, fontSize: 10.5 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<TornadoTooltip />}
            cursor={{ fill: chart.grid, opacity: 0.5 }}
          />
          <ReferenceLine
            x={base}
            stroke={chart.neutral}
            strokeDasharray="4 4"
            label={{
              value: "base",
              position: "top",
              fill: chart.neutral,
              fontSize: 10,
            }}
          />
          <Bar
            dataKey="offset"
            stackId="t"
            fill="transparent"
            isAnimationActive={false}
            name="offset"
          />
          <Bar dataKey="lowSpan" stackId="t" fill={chart.neutral} name="At −20%" />
          <Bar dataKey="highSpan" stackId="t" fill={chart.accent} name="At +20%" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
