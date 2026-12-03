"use client";

import { useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { cn } from "cn";
import { formatEuro, formatMonth } from "@/lib/format";
import type { MonthlyRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function MonthlyTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as MonthlyRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={formatMonth(row.month)}
      items={[
        { label: "Revenue", value: formatEuro(row.revenue) },
        { label: "ADR", value: formatEuro(row.adr, { decimals: 2 }) },
      ]}
    />
  );
}

/** Monthly revenue bars (gradient blue) with the ADR line (amber) above them.
    The legend chips switch each series on and off; hovering a month lights
    its bar and dims the rest. */
export function MonthlyRevenueChart({ data }: { data: MonthlyRow[] }) {
  const chart = useChartTheme();
  const [show, setShow] = useState({ revenue: true, adr: true });
  const [active, setActive] = useState<number | null>(null);
  const gid = "rev-grad";

  const chip = (key: "revenue" | "adr", label: string, color: string) => (
    <button
      type="button"
      aria-pressed={show[key]}
      onClick={() => setShow((s) => ({ ...s, [key]: !s[key] }))}
      className={cn(
        "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all active:scale-95",
        show[key]
          ? "border-transparent bg-muted text-foreground"
          : "border-dashed text-muted-foreground line-through opacity-70",
      )}
    >
      <span
        className="size-2 rounded-full transition-transform"
        style={{ backgroundColor: color, transform: show[key] ? "scale(1)" : "scale(0.5)" }}
      />
      {label}
    </button>
  );

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center gap-2">
        {chip("revenue", "Revenue", chart.primary)}
        {chip("adr", "ADR", chart.accent)}
      </div>
      <div className="h-[310px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
            onMouseMove={(st) => {
              const i = Number(st?.activeTooltipIndex);
              setActive(Number.isFinite(i) ? i : null);
            }}
            onMouseLeave={() => setActive(null)}
          >
            <defs>
              <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={chart.primary} stopOpacity={1} />
                <stop offset="100%" stopColor={chart.primary} stopOpacity={0.35} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="month"
              tickFormatter={(v: string) => formatMonth(v)}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: chart.grid }}
              minTickGap={44}
            />
            <YAxis
              yAxisId="revenue"
              hide={!show.revenue}
              tickCount={4}
              tickFormatter={(v: number) => formatEuro(v, { compact: true })}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={show.revenue ? 56 : 0}
            />
            <YAxis
              yAxisId="adr"
              hide={!show.adr}
              orientation="right"
              tickCount={4}
              tickFormatter={(v: number) => `€${v}`}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={show.adr ? 44 : 0}
            />
            <Tooltip content={<MonthlyTooltip />} cursor={{ fill: chart.grid, opacity: 0.35 }} />
            {show.revenue ? (
              <Bar
                yAxisId="revenue"
                dataKey="revenue"
                name="Revenue"
                radius={[5, 5, 0, 0]}
                maxBarSize={data.length === 1 ? 64 : 22}
                animationDuration={900}
                animationEasing="ease-out"
              >
                {data.map((row, i) => (
                  <Cell
                    key={row.month}
                    fill={`url(#${gid})`}
                    fillOpacity={active == null || active === i ? 1 : 0.35}
                    style={{ transition: "fill-opacity .2s" }}
                  />
                ))}
              </Bar>
            ) : null}
            {show.adr ? (
              <Line
                yAxisId="adr"
                type="monotone"
                dataKey="adr"
                name="ADR"
                stroke={chart.accent}
                strokeWidth={2.25}
                animationDuration={1300}
                dot={
                  data.length === 1
                    ? { r: 3, fill: chart.accent, stroke: chart.surface, strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 5, fill: chart.accent, stroke: chart.surface, strokeWidth: 2 }}
                style={{ filter: "drop-shadow(0 2px 4px rgba(245,158,11,.35))" }}
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
