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
  const z = (x - mu) / (sigma * Math.SQRT2);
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
      title={`Non-group demand = ${formatNumber(point.x, 1)} rooms`}
      items={[
        { label: "Chance demand is higher", value: formatPercent(normalSf(point.x, mu, sigma) * 100) },
      ]}
    />
  );
}

/**
 * Non-group demand distribution N(mu, sigma) — one primary blue curve,
 * with the two capacities of the block comparison as reference lines:
 * rooms left for non-group guests if the group is accepted (C − G) amber,
 * available rooms (C) brick; the mean demand is the grey dashed line.
 */
export function M2DistributionChart({ result }: { result: M2Result }) {
  const chart = useChartTheme();

  /* Upper bound covers both the distribution tail and the hotel itself, so
     the "Rooms in hotel" reference line always renders inside the domain
     (in quiet months capacity can sit beyond mu + 4 sigma). */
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

  const roomsLeft = result.capacity - result.rooms;

  const legend = [
    {
      label: `Expected non-group demand ${formatNumber(result.mu, 1)}`,
      color: chart.neutral,
      dashed: true,
    },
    {
      label: `Rooms left if accepted ${formatNumber(roomsLeft, 0)}`,
      color: chart.accent,
      dashed: true,
    },
    {
      label: `Available rooms ${formatNumber(result.capacity)}`,
      color: chart.negative,
      dashed: false,
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pb-3 text-xs text-muted-foreground">
        {legend.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 rounded-full"
              style={{
                background: item.dashed
                  ? `repeating-linear-gradient(to right, ${item.color} 0 4px, transparent 4px 8px)`
                  : item.color,
              }}
            />
            {item.label}
          </span>
        ))}
      </div>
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
            />
            <ReferenceLine
              x={roomsLeft}
              stroke={chart.accent}
              strokeDasharray="5 4"
            />
            <ReferenceLine x={result.capacity} stroke={chart.negative} />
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
    </div>
  );
}
