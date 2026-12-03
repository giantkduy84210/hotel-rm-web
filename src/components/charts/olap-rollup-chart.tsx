"use client";

import {
  Bar,
  Cell,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatDateShort } from "@/lib/format";
import {
  formatMeasureCompact,
  formatMeasureValue,
  formatPeriod,
  olapMeasureLabel,
} from "@/lib/olap";
import type { OlapMeasure, RollupRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function RollupTooltip({
  active,
  payload,
  measure,
}: RechartsTooltipProps & { measure: OlapMeasure }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as RollupRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={formatPeriod(row.period)}
      items={[
        {
          label: olapMeasureLabel(measure),
          value: formatMeasureValue(row.value, measure),
          color: undefined,
        },
      ]}
    />
  );
}

/** Roll-up — one flat primary blue bar per period at the selected level.
    At the day level the series has hundreds of points, so it switches to a
    line: bars one pixel wide read as a filled block, a line still shows the
    nightly shape. */
export function OlapRollupChart({
  data,
  measure,
  active = null,
  onActive,
}: {
  data: RollupRow[];
  measure: OlapMeasure;
  /** Period currently highlighted (from the chart or the table). */
  active?: string | null;
  onActive?: (period: string | null) => void;
}) {
  const chart = useChartTheme();
  const dense = data.length > 60;

  return (
    <div className="h-[360px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          onMouseMove={(st) => {
            const i = Number(st?.activeTooltipIndex);
            onActive?.(Number.isFinite(i) && data[i] ? data[i].period : null);
          }}
          onMouseLeave={() => onActive?.(null)}
        >
          <defs>
            <linearGradient id="rollup-grad" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={chart.primary} stopOpacity={1} />
              <stop offset="100%" stopColor={chart.primary} stopOpacity={0.45} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke={chart.grid}
            strokeDasharray="2 4"
            vertical={false}
          />
          <XAxis
            dataKey="period"
            tickFormatter={(v: string) =>
              /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDateShort(v) : formatPeriod(v)
            }
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={16}
          />
          <YAxis
            tickCount={4}
            tickFormatter={(v: number) => formatMeasureCompact(v, measure)}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <Tooltip
            cursor={{ fill: chart.grid, opacity: 0.5 }}
            content={<RollupTooltip measure={measure} />}
          />
          {dense ? (
            <Line
              type="monotone"
              dataKey="value"
              name={olapMeasureLabel(measure)}
              stroke={chart.primary}
              strokeWidth={1.75}
              dot={false}
              activeDot={{ r: 4, fill: chart.accent, stroke: chart.surface, strokeWidth: 2 }}
              animationDuration={900}
            />
          ) : (
            <Bar
              dataKey="value"
              name={olapMeasureLabel(measure)}
              fill="url(#rollup-grad)"
              radius={[6, 6, 0, 0]}
              maxBarSize={26}
              animationDuration={800}
            >
              {data.map((row) => (
                <Cell
                  key={row.period}
                  fill={active === row.period ? chart.accent : "url(#rollup-grad)"}
                  fillOpacity={active == null || active === row.period ? 1 : 0.4}
                  style={{ transition: "fill-opacity .2s" }}
                />
              ))}
            </Bar>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
