"use client";

import { Bar, BarChart, CartesianGrid, Legend, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro } from "@/lib/format";
import { ChartTooltip, type RechartsTooltipProps } from "@/components/charts/chart-tooltip";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface RevparYearRow {
  month: number;
  this_year: number | null;
  last_year: number | null;
}

function YearTooltip({ active, payload, thisYear }: RechartsTooltipProps & { thisYear: number }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as RevparYearRow | undefined;
  if (!row) return null;
  const change =
    row.this_year != null && row.last_year ? ((row.this_year - row.last_year) / row.last_year) * 100 : null;
  return (
    <ChartTooltip
      title={MONTHS[row.month - 1]}
      items={[
        { label: String(thisYear - 1), value: row.last_year != null ? formatEuro(row.last_year, { decimals: 2 }) : "—" },
        { label: String(thisYear), value: row.this_year != null ? formatEuro(row.this_year, { decimals: 2 }) : "still to come" },
        ...(change != null ? [{ label: "Change", value: `${change >= 0 ? "+" : ""}${change.toFixed(1)}%` }] : []),
      ]}
    />
  );
}

/** Revenue per available room by month: this year beside last year. Months
    still to come show last year only; clicking one opens its rate plan. */
export function RevparYearChart({
  data,
  thisYear,
  onPickMonth,
}: {
  data: RevparYearRow[];
  thisYear: number;
  onPickMonth?: (month: number) => void;
}) {
  const chart = useChartTheme();
  const top = Math.max(50, Math.ceil(Math.max(0, ...data.flatMap((r) => [r.this_year ?? 0, r.last_year ?? 0])) / 50) * 50);
  const ticks = Array.from({ length: top / 50 + 1 }, (_, i) => i * 50);
  const coming = data.filter((r) => r.this_year == null).map((r) => r.month);
  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          barGap={2}
          style={{ cursor: onPickMonth && coming.length ? "pointer" : undefined }}
          onClick={(st) => {
            const i = Number(st?.activeTooltipIndex);
            if (Number.isFinite(i) && onPickMonth) onPickMonth(data[i].month);
          }}
        >
          <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="month"
            tickFormatter={(m: number) => MONTHS[m - 1]}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          {coming.length ? (
            <ReferenceArea x1={coming[0]} x2={coming[coming.length - 1]} fill={chart.primary} fillOpacity={0.07} stroke="none" ifOverflow="visible" />
          ) : null}
          <YAxis
            domain={[0, top]}
            ticks={ticks}
            tickFormatter={(v: number) => `€${v}`}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<YearTooltip thisYear={thisYear} />} cursor={{ fill: chart.grid, opacity: 0.35 }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="last_year" name={String(thisYear - 1)} fill={chart.axis} fillOpacity={0.45} radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Bar dataKey="this_year" name={String(thisYear)} fill={chart.primary} radius={[4, 4, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
