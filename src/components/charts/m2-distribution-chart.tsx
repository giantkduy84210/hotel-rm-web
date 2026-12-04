"use client";

import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import type { M2Result } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface DistPoint {
  x: number;
  density: number;
  /** Density kept only where demand leaves the block empty; null elsewhere. */
  empty: number | null;
  /** Density kept only inside the block comparison band; null elsewhere. */
  partial: number | null;
  /** Density kept only past capacity, where the hotel sells out; null elsewhere. */
  full: number | null;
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

/** How much of the block other guests are expected to fill, in words. */
function displacedShare(displaced: number, rooms: number): string {
  const rounded = Math.round(displaced);
  if (rounded === 0) return `barely any of the ${formatNumber(rooms)}`;
  if (rounded >= rooms) return `all ${formatNumber(rooms)}`;
  return `about ${formatNumber(rounded)} of the ${formatNumber(rooms)}`;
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
 * The area under the curve is filled one shade per case for the block if
 * the group is refused: grey where demand leaves those rooms empty, amber
 * where other guests take part of them, red past capacity where the hotel
 * sells out and the whole block would have sold. The label on the band is
 * what those rooms earn if the group is refused.
 */
export function M2DistributionChart({
  result,
  displacedRevenue,
}: {
  result: M2Result;
  /** What other guests would pay for the group's rooms: the same figure
   *  the "If we refuse" card shows, passed in so the two never disagree. */
  displacedRevenue: number;
}) {
  const chart = useChartTheme();

  /* Upper bound covers both the distribution tail and the hotel itself, so
     the "Rooms in hotel" reference line always renders inside the domain
     (in quiet months capacity can sit beyond mu + 4 sigma). */
  const hi = Math.max(result.capacity, result.mu + 4 * result.sigma);
  const lo = result.mu - 4 * result.sigma;

  const roomsLeft = result.capacity - result.rooms;

  const points = useMemo<DistPoint[]>(() => {
    const n = 121;
    return Array.from({ length: n }, (_, i) => {
      const x = lo + (i * (hi - lo)) / (n - 1);
      const z = (x - result.mu) / result.sigma;
      const density = Math.exp(-0.5 * z * z) / (result.sigma * Math.sqrt(2 * Math.PI));
      return {
        x,
        density,
        empty: x < roomsLeft ? density : null,
        partial: x >= roomsLeft && x <= result.capacity ? density : null,
        full: x > result.capacity ? density : null,
      };
    });
  }, [result, lo, hi, roomsLeft]);

  const domain: [number, number] = [lo, hi];

  /* Share of nights by what happens to the block if the group is refused:
     demand below the leftover rooms (empty), inside the block (partly
     taken), or past capacity (sold out, whole block gone). */
  const sellout = normalSf(result.capacity, result.mu, result.sigma);
  const reaches = normalSf(roomsLeft, result.mu, result.sigma);
  const zones = {
    empty: 1 - reaches,
    partial: reaches - sellout,
    full: sellout,
  };

  const legend: {
    label: string;
    color: string;
    swatch: "line" | "fill";
    dashed?: boolean;
  }[] = [
    {
      label: `Expected non-group demand ${formatNumber(result.mu, 1)}`,
      color: chart.neutral,
      swatch: "line",
      dashed: true,
    },
    {
      label: `Rooms left if accepted ${formatNumber(roomsLeft, 0)}`,
      color: chart.accent,
      swatch: "line",
      dashed: true,
    },
    {
      label: `Available rooms ${formatNumber(result.capacity)}`,
      color: chart.negative,
      swatch: "line",
    },
    {
      label: `Rooms sit empty ${formatPercent(zones.empty * 100, 0)} of nights`,
      color: chart.neutral,
      swatch: "fill",
    },
    {
      label: `Rooms partly taken ${formatPercent(zones.partial * 100, 0)} of nights`,
      color: chart.accent,
      swatch: "fill",
    },
    {
      label: `Hotel sells out ${formatPercent(zones.full * 100, 0)} of nights`,
      color: chart.negative,
      swatch: "fill",
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pb-3 text-xs text-muted-foreground">
        {legend.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            {item.swatch === "fill" ? (
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-4 rounded-sm"
                style={{ background: item.color, opacity: 0.4 }}
              />
            ) : (
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-4 rounded-full"
                style={{
                  background: item.dashed
                    ? `repeating-linear-gradient(to right, ${item.color} 0 4px, transparent 4px 8px)`
                    : item.color,
                }}
              />
            )}
            {item.label}
          </span>
        ))}
      </div>
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 12, right: 12, left: 4, bottom: 0 }}>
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
            <Area
              dataKey="empty"
              name="Empty nights"
              stroke="none"
              fill={chart.neutral}
              fillOpacity={0.12}
              activeDot={false}
            />
            <Area
              dataKey="partial"
              name="Partly taken nights"
              stroke="none"
              fill={chart.accent}
              fillOpacity={0.25}
              activeDot={false}
            />
            <Area
              dataKey="full"
              name="Sold-out nights"
              stroke="none"
              fill={chart.negative}
              fillOpacity={0.15}
              activeDot={false}
            />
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
            <ReferenceArea
              x1={roomsLeft}
              x2={result.capacity}
              fill="transparent"
              stroke="none"
              label={{
                value: `${formatEuro(displacedRevenue)} if we refuse`,
                position: "insideTop",
                fill: chart.accent,
                fontSize: 11,
                fontWeight: 600,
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
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="pt-3 text-[13px] leading-relaxed text-muted-foreground">
        On a night like this other guests would fill{" "}
        {displacedShare(result.displaced_rooms, result.rooms)}: partly across
        the amber band, fully on the nights the hotel sells out. Refusing would
        earn {formatEuro(displacedRevenue)} over {formatNumber(result.nights)}{" "}
        {result.nights === 1 ? "night" : "nights"}; the lowest group rate that
        beats that is {formatEuro(result.breakeven_rate, { decimals: 2 })}.
      </p>
    </div>
  );
}
