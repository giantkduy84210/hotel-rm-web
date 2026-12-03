"use client";

import { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { cn } from "cn";
import { formatDate, formatDateShort, formatNumber } from "@/lib/format";
import type { ForecastPoint } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

type ChartRow = {
  date: string;
  actual?: number;
  forecast?: number;
  /** Connector segment: the last actual value and the first forecast value,
      so the two series are drawn joined instead of with a gap. */
  bridge?: number;
};

function ForecastTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload as ChartRow | undefined;
  if (!point) return null;
  const items: { label: string; value: string }[] = [];
  if (point.actual != null) {
    items.push({ label: "Actual rooms", value: formatNumber(point.actual, 1) });
  }
  if (point.forecast != null) {
    items.push({ label: "Forecast rooms", value: formatNumber(point.forecast, 1) });
  }
  if (items.length === 0) return null;
  return <ChartTooltip title={formatDate(point.date)} items={items} />;
}

/**
 * Nightly forecast in context — the run of actual nights leading into the
 * forecast window (muted), then the forecast itself (primary blue with a
 * flat low-opacity fill) and the dashed amber capacity line. A divider marks
 * where the data ends and the forecast begins.
 */
export function ForecastChart({
  data,
  capacity,
  history = [],
}: {
  data: ForecastPoint[];
  capacity?: number;
  /** Actual rooms sold per night, ending where the forecast begins. */
  history?: { date: string; rooms: number }[];
}) {
  const chart = useChartTheme();
  const [show, setShow] = useState({ actual: true, forecast: true, capacity: true });

  /* Merge actuals and forecast onto one X axis; dates are normalized to
     YYYY-MM-DD (occupancy dates arrive with a time suffix). The bridge
     values carry the two end-points of the join, so the forecast line starts
     at the last actual night instead of a category-wide gap. */
  const rows = useMemo<ChartRow[]>(() => {
    const cut = data.length > 0 ? data[0].date.slice(0, 10) : null;
    const past: ChartRow[] = history
      .filter((h) => cut == null || h.date.slice(0, 10) < cut)
      .slice(-Math.max(data.length, 14))
      .map((h) => ({ date: h.date.slice(0, 10), actual: h.rooms }));
    const future: ChartRow[] = data.map((p) => ({
      date: p.date.slice(0, 10),
      forecast: p.rooms,
    }));
    const lastActual = past.length ? past[past.length - 1].actual : undefined;
    if (lastActual != null && future.length > 0) {
      past[past.length - 1].bridge = lastActual;
      future[0].bridge = future[0].forecast;
    }
    return [...past, ...future];
  }, [data, history]);

  const firstForecastDate = data.length > 0 ? data[0].date.slice(0, 10) : null;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        {(
          [
            { key: "actual", label: "Actual", color: chart.axis, on: true },
            { key: "forecast", label: "Forecast", color: chart.primary, on: true },
            { key: "capacity", label: "Capacity", color: chart.accent, on: Boolean(capacity) },
          ] as const
        )
          .filter((c) => c.on)
          .map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={show[c.key]}
              onClick={() => setShow((v) => ({ ...v, [c.key]: !v[c.key] }))}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all active:scale-95",
                show[c.key]
                  ? "border-transparent bg-muted text-foreground"
                  : "border-dashed text-muted-foreground line-through opacity-70",
              )}
            >
              <span
                className="size-2 rounded-full transition-transform"
                style={{ backgroundColor: c.color, transform: show[c.key] ? "scale(1)" : "scale(0.5)" }}
              />
              {c.label}
            </button>
          ))}
      </div>
      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) => formatDateShort(v)}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: chart.grid }}
              minTickGap={44}
            />
            <YAxis
              tickCount={4}
              domain={[
                (dataMin: number) =>
                  Math.max(0, Math.floor((dataMin - 15) / 10) * 10),
                (dataMax: number) =>
                  Math.ceil(
                    (Math.max(dataMax, capacity ?? 0) + 5) / 10,
                  ) * 10,
              ]}
              tickFormatter={(v: number) => formatNumber(v)}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <defs>
              <linearGradient id="fc-grad" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={chart.primary} stopOpacity={0.35} />
                <stop offset="100%" stopColor={chart.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Tooltip
              content={<ForecastTooltip />}
              cursor={{ stroke: chart.axis, strokeDasharray: "3 3" }}
            />
            {firstForecastDate ? (
              <ReferenceLine
                x={firstForecastDate}
                stroke={chart.grid}
                strokeDasharray="4 4"
              />
            ) : null}
            {capacity && show.capacity ? (
              <ReferenceLine
                y={capacity}
                stroke={chart.accent}
                strokeDasharray="5 4"
                label={{
                  value: formatNumber(capacity),
                  position: "insideTopRight",
                  fill: chart.accent,
                  fontSize: 10,
                }}
              />
            ) : null}
            {show.actual ? (
              <Area
                type="monotone"
                dataKey="actual"
                name="Actual rooms"
                stroke={chart.axis}
                strokeWidth={1.75}
                fill="none"
                dot={false}
                activeDot={{ r: 4, fill: chart.axis, stroke: chart.surface, strokeWidth: 2 }}
                animationDuration={900}
              />
            ) : null}
            {show.forecast ? (
              <Area
                type="monotone"
                dataKey="forecast"
                name="Forecast rooms"
                stroke={chart.primary}
                strokeWidth={2.5}
                fill="url(#fc-grad)"
                dot={false}
                activeDot={{ r: 5, fill: chart.accent, stroke: chart.surface, strokeWidth: 2 }}
                animationDuration={1400}
                style={{ filter: "drop-shadow(0 3px 5px rgba(74,125,255,.35))" }}
              />
            ) : null}
            {show.forecast ? (
              <Line
                type="monotone"
                dataKey="bridge"
                name="Join"
                stroke={chart.primary}
                strokeWidth={2.5}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
