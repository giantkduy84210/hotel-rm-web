"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatNumber } from "@/lib/format";
import { bySeasonOrder } from "@/lib/seasons";
import type { CubeRow } from "@/lib/types";
import {
  ChartTooltip,
  type RechartsTooltipProps,
} from "@/components/charts/chart-tooltip";

interface CubeRecord extends Record<string, string | number> {
  season: string;
}

function CubeTooltip({
  active,
  payload,
  label,
  hotels,
}: RechartsTooltipProps & { hotels: string[] }) {
  if (!active || !payload?.length) return null;
  const record = payload[0]?.payload as CubeRecord | undefined;
  if (!record) return null;
  const season = typeof label === "string" ? label : record.season;
  const items = hotels.flatMap((hotel) => {
    const nights = record[hotel];
    const revenue = record[`${hotel}|revenue`];
    if (nights == null) return [];
    return [
      {
        label: `${hotel} room-nights`,
        value: formatNumber(Number(nights)),
      },
      { label: `${hotel} revenue`, value: formatEuro(Number(revenue ?? 0)) },
    ];
  });
  if (items.length === 0) return null;
  return <ChartTooltip title={season} items={items} />;
}

/**
 * Dice sub-cube — room-nights by season, grouped by hotel, one small
 * multiple per year. Bordered panels, one per year.
 */
export function OlapCubeChart({
  rows,
  hotels,
  years,
}: {
  rows: CubeRow[];
  hotels: string[];
  years: number[];
}) {
  const chart = useChartTheme();

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {years.map((year) => {
        const yearRows = rows.filter((r) => r.year === year);
        const seasons = [
          ...new Set(bySeasonOrder(yearRows).map((r) => r.season)),
        ];
        const data: CubeRecord[] = seasons.map((season) => {
          const record: CubeRecord = { season };
          for (const hotel of hotels) {
            const match = yearRows.find(
              (r) => r.season === season && r.hotel === hotel,
            );
            record[hotel] = match?.room_nights ?? 0;
            record[`${hotel}|revenue`] = match?.revenue ?? 0;
          }
          return record;
        });
        return (
          <div key={year} className="rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground mb-2 text-center">{year}</p>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data}
                  margin={{ top: 4, right: 4, left: -14, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke={chart.grid}
                    strokeDasharray="2 4"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="season"
                    tick={{ fill: chart.axis, fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: chart.grid }}
                  />
                  <YAxis
                    tickCount={3}
                    tickFormatter={(v: number) =>
                      new Intl.NumberFormat("en", {
                        notation: "compact",
                      }).format(v)
                    }
                    tick={{ fill: chart.axis, fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                  />
                  <Tooltip
                    cursor={{ fill: chart.grid, opacity: 0.5 }}
                    content={<CubeTooltip hotels={hotels} />}
                  />
                  {hotels.map((hotel, i) => (
                    <Bar
                      key={hotel}
                      dataKey={hotel}
                      name={hotel}
                      fill={chart.series[i % chart.series.length]}
                      radius={[1, 1, 0, 0]}
                      maxBarSize={24}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })}
    </div>
  );
}
