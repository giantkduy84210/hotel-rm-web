"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatDateShort, formatEuro } from "@/lib/format";
import type { M3BidPrice } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

function BidPriceTooltip({
  active,
  payload,
  label,
}: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const items = payload
    .filter((p) => typeof p.value === "number" && p.value > 0)
    .map((p) => ({
      label: String(p.name ?? p.dataKey ?? ""),
      value: formatEuro(Number(p.value), { decimals: 2 }),
      color: p.color,
    }));
  if (items.length === 0) return null;
  return <ChartTooltip title={formatDateShort(String(label))} items={items} />;
}

/** Bid prices (capacity duals) by night, grouped per room type. */
export function M3BidPriceChart({ bidPrices }: { bidPrices: M3BidPrice[] }) {
  const chart = useChartTheme();

  const { data, types } = useMemo(() => {
    const typeSet = Array.from(new Set(bidPrices.map((b) => b.room_type))).sort();
    const dates = Array.from(new Set(bidPrices.map((b) => b.date))).sort();
    const rows = dates.map((date) => {
      const row: Record<string, number | string> = { date };
      for (const t of typeSet) {
        const found = bidPrices.find((b) => b.date === date && b.room_type === t);
        row[t] = found ? found.bid_price : 0;
      }
      return row;
    });
    return { data: rows, types: typeSet };
  }, [bidPrices]);

  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        No binding capacity constraints in this window — every bid price is zero,
        so spare capacity remains after accepting the optimal offer set.
      </p>
    );
  }

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v: string) => formatDateShort(v)}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
            minTickGap={30}
          />
          <YAxis
            tickFormatter={(v: number) => formatEuro(v, { decimals: 0 })}
            tick={{ fill: chart.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <Tooltip content={<BidPriceTooltip />} cursor={{ fill: chart.grid, opacity: 0.35 }} />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
          {types.map((t, i) => (
            <Bar
              key={t}
              dataKey={t}
              name={`Type ${t}`}
              fill={chart.series[i % chart.series.length]}
              radius={[3, 3, 0, 0]}
              maxBarSize={22}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
