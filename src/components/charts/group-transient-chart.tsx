"use client";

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
import { formatEuro, formatPercent } from "@/lib/format";
import { bySeasonOrder } from "@/lib/seasons";
import type { GroupTransientRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface ShareRow extends GroupTransientRow {
  Groups: number;
  Transient: number;
}

function GroupTransientTooltip({
  active,
  payload,
  colors,
}: RechartsTooltipProps & { colors: { groups: string; transient: string } }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as ShareRow | undefined;
  if (!row) return null;
  return (
    <ChartTooltip
      title={`${row.season} season`}
      items={[
        {
          label: "Groups",
          value: formatPercent(row.group_pct),
          color: colors.groups,
        },
        {
          label: "Transient & other",
          value: formatPercent(row.transient_pct),
          color: colors.transient,
        },
        {
          label: "Group revenue",
          value: formatEuro(row.group_revenue, { compact: true }),
        },
        {
          label: "Total revenue",
          value: formatEuro(row.total_revenue, { compact: true }),
        },
      ]}
    />
  );
}

/** Revenue share of Groups (brass) vs transient (viridian), stacked to 100%. */
export function GroupTransientChart({ data }: { data: GroupTransientRow[] }) {
  const chart = useChartTheme();
  const rows: ShareRow[] = bySeasonOrder(data).map((r) => ({
    ...r,
    Groups: r.group_pct ?? 0,
    Transient: r.transient_pct ?? 0,
  }));
  const colors = { groups: chart.series[1], transient: chart.viridian };

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="season"
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: chart.grid }}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fill: chart.axis, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip
            content={<GroupTransientTooltip colors={colors} />}
            cursor={{ fill: chart.grid, opacity: 0.5 }}
          />
          <Legend
            iconType="square"
            iconSize={8}
            wrapperStyle={{
              fontSize: 11,
              paddingTop: 8,
              fontFamily: "var(--font-plex-mono), monospace",
            }}
          />
          <Bar
            dataKey="Groups"
            stackId="share"
            name="Groups"
            fill={colors.groups}
            maxBarSize={56}
          />
          <Bar
            dataKey="Transient"
            stackId="share"
            name="Transient & other"
            fill={colors.transient}
            maxBarSize={56}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
