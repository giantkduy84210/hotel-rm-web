"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatNumber, formatPercent } from "@/lib/format";
import type { M2Result } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface DistPoint {
  x: number;
  density: number;
}

/** Abramowitz & Stegun 7.1.26 error function (max error 1.5e-7). */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

/** Upper-tail probability P(D > x) for D ~ N(mu, sigma^2). */
function normalSf(x: number, mu: number, sigma: number): number {
  const z = (x - mu) / sigma;
  return 0.5 * (1 - erf(z));
}

function DistTooltip({
  active,
  payload,
  mu,
  sigma,
}: RechartsTooltipProps & { mu: number; sigma: number }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload as DistPoint | undefined;
  if (!point) return null;
  return (
    <ChartTooltip
      title={`Individual-guest demand = ${formatNumber(point.x, 1)} rooms`}
      items={[
        { label: "Chance demand is higher", value: formatPercent(normalSf(point.x, mu, sigma) * 100) },
      ]}
    />
  );
}

/**
 * Individual-guest demand distribution N(mu, sigma) — one primary blue curve,
 * with the decision markers as reference lines: expected demand dashed gray,
 * rooms kept for individual guests amber, rooms in hotel brick.
 */
export function M2DistributionChart({ result }: { result: M2Result }) {
  const chart = useChartTheme();

  /* Upper bound covers both the distribution tail and the hotel itself, so
     the "Rooms in hotel" reference line always renders inside the domain
     (in the low season capacity can sit beyond mu + 4 sigma). */
  const hi = Math.max(result.capacity, result.mu + 4 * result.sigma);
  const lo = result.mu - 4 * result.sigma;

  const points = useMemo<DistPoint[]>(() => {
    const n = 121;
    return Array.from({ length: n }, (_, i) => {
      const x = lo + (i * (hi - lo)) / (n - 1);
      const z = (x - result.mu) / result.sigma;
      return {
        x,
        density: Math.exp(-0.5 * z * z) / (result.sigma * Math.sqrt(2 * Math.PI)),
      };
    });
  }, [result, lo, hi]);

  const domain: [number, number] = [lo, hi];

  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 12, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
          <XAxis
            type="number"
            dataKey="x"
            domain={domain}
            tickCount={5}
            tickFormatter={(v: number) => formatNumber(v)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          <YAxis hide domain={[0, "dataMax + 0.005"]} />
          <Tooltip content={<DistTooltip mu={result.mu} sigma={result.sigma} />} />
          <ReferenceLine
            x={result.mu}
            stroke={chart.neutral}
            strokeDasharray="2 3"
            label={{ value: `Expected demand ${formatNumber(result.mu, 1)}`, position: "insideTopLeft", fill: chart.neutral, fontSize: 10 }}
          />
          <ReferenceLine
            x={result.y_star}
            stroke={chart.accent}
            strokeDasharray="5 4"
            label={{
              value: `Kept for individual guests ${formatNumber(result.y_star, 1)}`,
              position: "insideTopRight",
              fill: chart.accent,
              fontSize: 10,
            }}
          />
          <ReferenceLine
            x={result.capacity}
            stroke={chart.negative}
            label={{
              value: `Rooms in hotel ${formatNumber(result.capacity)}`,
              position: "insideBottomRight",
              fill: chart.negative,
              fontSize: 10,
            }}
          />
          <Line
            type="monotone"
            dataKey="density"
            stroke={chart.primary}
            strokeWidth={2}
            dot={false}
            name="Density"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
