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

/** Bid prices (capacity duals) by night — grouped per room type, muted ramp. */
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
      <p className="py-12 text-center text-[13px] text-muted-foreground">
        Plenty of spare capacity in this window — no room type has a positive
        minimum rate. Offers can still be infeasible when per-type capacity is
        exhausted.
      </p>
    );
  }

  return (
    <div
      className="w-full overflow-x-auto pb-2"
      tabIndex={0}
      role="region"
      aria-label="Bid price by night — scroll horizontally for more nights"
    >
      <div
        className="h-[300px]"
        style={{ minWidth: Math.max(560, data.length * 84) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) => formatDateShort(v)}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: chart.grid }}
              interval={0}
              minTickGap={0}
            />
            <YAxis
              tickCount={4}
              tickFormatter={(v: number) => formatEuro(v, { decimals: 0 })}
              tick={{ fill: chart.axis, fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <Tooltip content={<BidPriceTooltip />} cursor={{ fill: chart.grid, opacity: 0.5 }} />
            <Legend
              iconType="square"
              iconSize={8}
              wrapperStyle={{
                fontSize: 11,
                paddingTop: 8,
                fontFamily: "var(--font-inter), sans-serif",
              }}
            />
            {types.map((t, i) => (
              <Bar
                key={t}
                dataKey={t}
                name={`Type ${t}`}
                fill={chart.series[i % chart.series.length]}
                radius={[1, 1, 0, 0]}
                maxBarSize={20}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
