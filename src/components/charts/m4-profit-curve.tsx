"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface ProfitPoint {
  b: number;
  profit: number;
  overbooking: number;
  eWalks: number;
  pWalk: number;
}

/* ------------------------------------------------------------------ */
/* Exact client-side mirror of the backend M4 objective:               */
/*   pi(B) = r * E[min(S, C)] - c_w * E[(S - C)+],   S ~ Binomial(B, p) */
/* (models/m4_overbooking.py::expected_pi).                            */
/* ------------------------------------------------------------------ */

/** Lanczos approximation (g=7) — stable log-gamma for the binomial pmf. */
function lnGamma(x: number): number {
  const cof = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  }
  const z = x - 1;
  const t = z + 7.5;
  let series = 0.99999999999980993;
  for (let i = 0; i < cof.length; i++) {
    series += cof[i] / (z + i + 1);
  }
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(series);
}

function expectedProfitAtB(
  B: number,
  C: number,
  p: number,
  r: number,
  cw: number,
): Omit<ProfitPoint, "b" | "overbooking"> {
  if (B <= 0 || p <= 0) return { profit: 0, eWalks: 0, pWalk: 0 };
  if (p >= 1) {
    return {
      profit: r * Math.min(B, C) - cw * Math.max(B - C, 0),
      eWalks: Math.max(B - C, 0),
      pWalk: B > C ? 1 : 0,
    };
  }
  // Pmf anchored at the mode, then iterated up/down for numerical stability.
  const mode = Math.min(B, Math.max(0, Math.floor((B + 1) * p)));
  const logMode =
    lnGamma(B + 1) -
    lnGamma(mode + 1) -
    lnGamma(B - mode + 1) +
    mode * Math.log(p) +
    (B - mode) * Math.log(1 - p);
  const pmf = new Float64Array(B + 1);
  pmf[mode] = Math.exp(logMode);
  for (let s = mode; s > 0; s--) {
    pmf[s - 1] = (pmf[s] * s * (1 - p)) / ((B - s + 1) * p);
  }
  for (let s = mode; s < B; s++) {
    pmf[s + 1] = (pmf[s] * (B - s) * p) / ((s + 1) * (1 - p));
  }
  let eMin = 0;
  let eOver = 0;
  let pWalk = 0;
  for (let s = 0; s <= B; s++) {
    const w = pmf[s];
    if (w <= 0) continue;
    eMin += Math.min(s, C) * w;
    eOver += Math.max(s - C, 0) * w;
    if (s > C) pWalk += w;
  }
  return { profit: r * eMin - cw * eOver, eWalks: eOver, pWalk };
}

function ProfitTooltip({
  active,
  payload,
}: RechartsTooltipProps) {
  if (active && payload?.length) {
    const row = payload[0]?.payload as ProfitPoint | undefined;
    if (row) {
      return (
        <ChartTooltip
          title={`Accepting ${formatNumber(row.b)} bookings`}
          items={[
            {
              label: "Expected profit",
              value: formatEuro(row.profit, { decimals: 0 }),
            },
            {
              label: "Extra bookings over capacity",
              value:
                row.overbooking > 0
                  ? `+${formatNumber(row.overbooking)} rooms`
                  : "none",
            },
            {
              label: "Chance of walking a guest",
              value: formatPercent(row.pWalk * 100, 2),
            },
            {
              label: "Walked guests to expect",
              value: formatNumber(row.eWalks, 2),
            },
          ]}
        />
      );
    }
  }
  return null;
}

/**
 * Expected profit pi(B) around B* — one primary blue curve, capacity as a
 * dashed amber line, the optimum pinned with an amber reference dot.
 * Mirrors the backend formula exactly. When flagged (no interior optimum
 * below the scan bound) the "Best" pin is hidden — the cap is not an optimum.
 */
export function M4ProfitCurve({
  capacity,
  bStar,
  showupProbability,
  adr,
  walkCost,
  flagged = false,
}: {
  capacity: number;
  bStar: number;
  showupProbability: number;
  adr: number;
  walkCost: number;
  flagged?: boolean;
}) {
  const chart = useChartTheme();

  const { data, profitAtBStar } = useMemo(() => {
    const C = capacity;
    const lo = Math.max(0, C - Math.max(30, Math.round(C * 0.15)));
    const spread = Math.max(25, (bStar - C) * 4);
    const hi = bStar + spread;
    // wide scan bounds (tiny show-up rates) put B* in the thousands: subsample
    // the x-range so the exact pmf is evaluated at most ~300 points
    const step = Math.max(1, Math.ceil((hi - lo) / 300));
    const points: ProfitPoint[] = [];
    for (let b = lo; b <= hi; b += step) {
      const { profit, eWalks, pWalk } = expectedProfitAtB(
        b,
        C,
        showupProbability,
        adr,
        walkCost,
      );
      points.push({ b, profit, overbooking: b - C, eWalks, pWalk });
    }
    // B* itself must be on the curve even when subsampling skips it
    if (!points.some((pt) => pt.b === bStar) && bStar >= lo && bStar <= hi) {
      const { profit, eWalks, pWalk } = expectedProfitAtB(
        bStar,
        C,
        showupProbability,
        adr,
        walkCost,
      );
      points.push({ b: bStar, profit, overbooking: bStar - C, eWalks, pWalk });
      points.sort((a, b) => a.b - b.b);
    }
    const atStar = points.find((pt) => pt.b === bStar);
    return { data: points, profitAtBStar: atStar?.profit ?? 0 };
  }, [capacity, bStar, showupProbability, adr, walkCost]);

  return (
    <div className="h-[320px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 24, right: 24, left: 0, bottom: 8 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="b"
            type="number"
            domain={["dataMin", "dataMax"]}
            allowDecimals={false}
            tickCount={6}
            tickFormatter={(v: number) => formatNumber(v)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            label={{
              value: "Bookings accepted",
              position: "insideBottom",
              offset: -4,
              fill: chart.axis,
              fontSize: 10,
            }}
          />
          <YAxis
            domain={[
              (dataMin: number) => Math.floor((dataMin * 0.98) / 1000) * 1000,
              (dataMax: number) => Math.ceil((dataMax * 1.02) / 1000) * 1000,
            ]}
            tickCount={4}
            tickFormatter={(v: number) => formatEuro(v, { compact: true })}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <Tooltip
            content={<ProfitTooltip />}
            cursor={{ stroke: chart.grid, strokeDasharray: "4 4" }}
          />
          <ReferenceLine
            x={capacity}
            stroke={chart.accent}
            strokeDasharray="5 4"
            label={{
              value: `Estimated rooms ${formatNumber(capacity)}`,
              position: "insideTopLeft",
              fill: chart.accent,
              fontSize: 10,
            }}
          />
          <Line
            type="monotone"
            dataKey="profit"
            name="Expected profit"
            stroke={chart.primary}
            strokeWidth={2.25}
            dot={false}
            activeDot={{ r: 4, fill: chart.accent, stroke: chart.surface, strokeWidth: 1.5 }}
          />
          {flagged ? null : (
            <ReferenceDot
              x={bStar}
              y={profitAtBStar}
              r={5.5}
              fill={chart.accent}
              stroke={chart.surface}
              strokeWidth={2}
              label={{
                value: `Best: ${formatNumber(bStar)}`,
                position: "top",
                fill: chart.accent,
                fontSize: 11,
                fontWeight: 600,
              }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
