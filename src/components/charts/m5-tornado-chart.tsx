"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  /** Endpoint minus base — the bar length drawn from the base line. */
  lowDelta: number | null;
  highDelta: number | null;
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

function TornadoTooltip({
  active,
  payload,
  shockPct,
}: RechartsTooltipProps & { shockPct: number }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as TornadoRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.label}
      items={[
        { label: "Base", value: formatEuro(row.base, { decimals: 2 }) },
        {
          label: `At −${shockPct}%`,
          value:
            row.low != null
              ? formatEuro(row.low, { decimals: 2 })
              : "not reachable",
        },
        {
          label: `At +${shockPct}%`,
          value:
            row.high != null
              ? formatEuro(row.high, { decimals: 2 })
              : "not reachable",
        },
      ]}
    />
  );
}

/**
 * Classic tornado — the required ADR at −x% and +x% of each input,
 * anchored on the dashed base line. Bars are plotted as deltas from the
 * base so they can extend either side without clipping; the x-axis labels
 * add the base back, so the axis and the tooltip show the same actual rate.
 */
export function M5TornadoChart({
  tornado,
  shockPct = 20,
}: {
  tornado: M5TornadoRow[];
  shockPct?: number;
}) {
  const chart = useChartTheme();

  const { data, domain, ticks, base } = useMemo(() => {
    const baseValue = tornado[0]?.base ?? 0;
    const rows: TornadoRow[] = tornado.map((row) => ({
      ...row,
      label: parameterLabel(row.parameter),
      lowDelta: row.low != null ? row.low - row.base : null,
      highDelta: row.high != null ? row.high - row.base : null,
    }));
    const deltas = rows.flatMap((row) => [row.lowDelta, row.highDelta]);
    const finite = deltas.filter((v): v is number => v != null);
    const minDelta = Math.min(0, ...finite);
    const maxDelta = Math.max(0, ...finite);
    const pad = Math.max(1, (maxDelta - minDelta) * 0.05);
    const candidateTicks = [
      minDelta,
      minDelta / 2,
      0,
      maxDelta / 2,
      maxDelta,
    ]
      .filter((value, index, list) => list.indexOf(value) === index)
      .sort((a, b) => a - b);
    return {
      data: rows,
      domain: [minDelta - pad, maxDelta + pad] as [number, number],
      ticks: candidateTicks,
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
    <div className="h-[280px] w-full">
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
            ticks={ticks}
            tickFormatter={(v: number) =>
              formatEuro(v + base, { decimals: 0 })
            }
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          {/* Wide enough for the longest plain-words label ("Guest price
              sensitivity") to sit on one line instead of wrapping. */}
          <YAxis
            type="category"
            dataKey="label"
            width={180}
            tick={{ fill: chart.axis, fontSize: 10.5 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<TornadoTooltip shockPct={shockPct} />}
            cursor={{ fill: chart.grid, opacity: 0.5 }}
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
          <ReferenceLine
            x={0}
            stroke={chart.neutral}
            strokeDasharray="4 4"
            label={{
              value: `base ${formatEuro(base, { decimals: 0 })}`,
              position: "top",
              fill: chart.neutral,
              fontSize: 10,
            }}
          />
          <Bar
            dataKey="lowDelta"
            name={`At −${shockPct}%`}
            fill={chart.neutral}
            maxBarSize={14}
            isAnimationActive={false}
          />
          <Bar
            dataKey="highDelta"
            name={`At +${shockPct}%`}
            fill={chart.accent}
            maxBarSize={14}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
