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
  offset: number;
  lowSpan: number;
  highSpan: number;
}

function TornadoTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as TornadoRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.parameter}
      items={[
        { label: "Base", value: formatEuro(row.base, { decimals: 2 }) },
        {
          label: "At −20%",
          value: row.low != null ? formatEuro(row.low, { decimals: 2 }) : "no root",
        },
        {
          label: "At +20%",
          value: row.high != null ? formatEuro(row.high, { decimals: 2 }) : "no root",
        },
      ]}
    />
  );
}

/** Classic tornado: required ADR at −20% / +20% of each input parameter. */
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
      <p className="py-12 text-center text-sm text-muted-foreground">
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
            strokeDasharray="3 3"
            horizontal={false}
          />
          <XAxis
            type="number"
            domain={domain}
            tickFormatter={(v: number) => formatEuro(v, { decimals: 0 })}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          <YAxis
            type="category"
            dataKey="parameter"
            width={124}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<TornadoTooltip />}
            cursor={{ fill: chart.grid, opacity: 0.3 }}
          />
          <ReferenceLine
            x={base}
            stroke={chart.axis}
            strokeDasharray="4 4"
            label={{
              value: "base",
              position: "top",
              fill: chart.axis,
              fontSize: 11,
            }}
          />
          <Bar
            dataKey="offset"
            stackId="t"
            fill="transparent"
            isAnimationActive={false}
            name="offset"
          />
          <Bar dataKey="lowSpan" stackId="t" fill={chart.series[1]} name="At −20%" />
          <Bar dataKey="highSpan" stackId="t" fill={chart.series[2]} name="At +20%" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
