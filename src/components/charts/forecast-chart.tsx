"use client";

import { useMemo } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatNumber } from "@/lib/format";
import { nightLabel } from "@/lib/guidance";
import type { NightLevels } from "@/hooks/use-night-levels";
import type { ForecastPoint } from "@/lib/types";
import { ChartTooltip, type RechartsTooltipProps } from "@/components/charts/chart-tooltip";

type Row = {
  date: string;
  /** Share of the rooms, in per cent. */
  actual?: number;
  forecast?: number;
  /** The last past night and the first forecast night, so the lines join. */
  bridge?: number;
};

function Tip({ active, payload, capacity }: RechartsTooltipProps & { capacity: number }) {
  if (!active || !payload?.length) return null;
  const r = payload[0]?.payload as Row | undefined;
  const v = r?.forecast ?? r?.actual;
  if (!r || v == null) return null;
  return (
    <ChartTooltip
      title={nightLabel(r.date)}
      items={[{ label: r.forecast != null ? "Expected" : "Sold", value: `${formatNumber((v * capacity) / 100, 0)} rooms, ${v.toFixed(0)}%` }]}
    />
  );
}

/**
 * Rooms expected each night, as a share of the hotel's rooms: the nights just
 * gone, then the forecast. The "full" line comes from the hotel's own setting,
 * and the nights above it are marked red, so the count on the page can be
 * found on the chart.
 */
export function ForecastChart({
  data,
  capacity,
  levels,
  history = [],
}: {
  data: ForecastPoint[];
  capacity: number;
  levels: NightLevels;
  history?: { date: string; rooms: number }[];
}) {
  const chart = useChartTheme();
  const pct = (rooms: number) => (100 * rooms) / capacity;

  const rows = useMemo<Row[]>(() => {
    const cut = data.length > 0 ? data[0].date.slice(0, 10) : null;
    const past: Row[] = history
      .filter((h) => cut == null || h.date.slice(0, 10) < cut)
      .slice(-Math.max(data.length, 14))
      .map((h) => ({ date: h.date.slice(0, 10), actual: pct(h.rooms) }));
    const future: Row[] = data.map((p) => ({ date: p.date.slice(0, 10), forecast: pct(p.rooms) }));
    if (past.length && future.length) {
      past[past.length - 1].bridge = past[past.length - 1].actual;
      future[0].bridge = future[0].forecast;
    }
    return [...past, ...future];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, history, capacity]);

  const values = rows.flatMap((r) => [r.actual, r.forecast]).filter((v): v is number => v != null);
  const lowest = Math.min(...values);
  const showQuiet = lowest < levels.quiet + 8;
  const floor = Math.max(0, Math.floor((Math.min(lowest, showQuiet ? levels.quiet : 100) - 5) / 10) * 10);
  const ticks = [];
  for (let v = floor; v <= 100; v += 10) ticks.push(v);
  const firstForecast = data.length > 0 ? data[0].date.slice(0, 10) : null;

  return (
    <div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 pb-3 text-[12px] text-muted-foreground">
        <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ backgroundColor: chart.axis }} />Nights just gone</li>
        <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ backgroundColor: chart.primary }} />Expected</li>
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-red-600" />Full night</li>
      </ul>
      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) => new Date(`${v}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
              tick={{ fill: chart.axis, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: chart.grid }}
              minTickGap={44}
            />
            <YAxis
              domain={[floor, 104]}
              ticks={ticks}
              tickFormatter={(v: number) => `${v}%`}
              tick={{ fill: chart.axis, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <defs>
              <linearGradient id="fc-grad" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={chart.primary} stopOpacity={0.25} />
                <stop offset="100%" stopColor={chart.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Tooltip content={<Tip capacity={capacity} />} cursor={{ stroke: chart.axis, strokeDasharray: "3 3" }} />
            {firstForecast ? <ReferenceLine x={firstForecast} stroke={chart.grid} strokeDasharray="4 4" /> : null}
            <ReferenceLine
              y={100}
              stroke={chart.accent}
              strokeDasharray="5 4"
              label={{ value: `All ${formatNumber(capacity)} rooms`, position: "insideTopRight", fill: chart.accent, fontSize: 11 }}
            />
            <ReferenceLine
              y={levels.full}
              stroke="#dc2626"
              strokeDasharray="2 3"
              label={{ value: `Full from ${levels.full}%`, position: "insideTopLeft", fill: "#dc2626", fontSize: 11 }}
            />
            {showQuiet ? (
              <ReferenceLine
                y={levels.quiet}
                stroke={chart.axis}
                strokeDasharray="2 3"
                label={{ value: `Quiet under ${levels.quiet}%`, position: "insideBottomLeft", fill: chart.axis, fontSize: 11 }}
              />
            ) : null}
            <Line type="linear" dataKey="actual" name="Sold" stroke={chart.axis} strokeWidth={1.75} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls />
            <Area
              type="linear"
              dataKey="forecast"
              name="Expected"
              stroke={chart.primary}
              strokeWidth={2.25}
              fill="url(#fc-grad)"
              isAnimationActive={false}
              activeDot={{ r: 5, stroke: chart.surface, strokeWidth: 2 }}
              dot={(p: { cx?: number; cy?: number; payload?: Row; index?: number }) =>
                p.payload?.forecast != null && p.payload.forecast >= levels.full && p.cx != null && p.cy != null ? (
                  <circle key={`d${p.index}`} cx={p.cx} cy={p.cy} r={4.5} fill="#dc2626" stroke={chart.surface} strokeWidth={1.5} />
                ) : (
                  <g key={`d${p.index}`} />
                )
              }
            />
            <Line type="linear" dataKey="bridge" name="Join" stroke={chart.primary} strokeWidth={2.25} dot={false} activeDot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
