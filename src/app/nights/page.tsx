"use client";

import { useState } from "react";
import { fetchComingNights } from "@/lib/api";
import type { ComingNights } from "@/lib/types";
import { formatNumber } from "@/lib/format";
import { useAnalytic } from "@/hooks/use-analytic";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { levelOf, useNightLevels } from "@/hooks/use-night-levels";
import { NightLevelsSetting } from "@/components/night-levels-setting";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ArrivalNightCard } from "@/components/what-if/arrival-night";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

const LEVEL = {
  full: { label: "Full", className: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-200" },
  busy: { label: "Busy", className: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100" },
  quiet: { label: "Quiet", className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100" },
} as const;

const dayName = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

const fetch14 = (hotel: string) => fetchComingNights(hotel, 14);

export default function ComingNightsPage() {
  const { hotel, hydrated } = useSelectedHotel();
  const { levels } = useNightLevels();
  const { data, error } = useAnalytic<ComingNights>(hotel, hydrated, fetch14);
  const [picked, setPicked] = useState<string | null>(null);
  const choose = (d: string) => {
    setPicked(d);
    if (window.innerWidth < 1024) {
      setTimeout(() => document.getElementById("night-detail")?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  };
  const night = data?.nights.find((n) => n.date === picked) ?? data?.nights[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader title="Coming nights" subtitle="How full each night will be and when to stop taking bookings." />
      {error ? <ErrorNote message={error} /> : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card>
          <CardContent className="p-0">
            {!data ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))}
              </div>
            ) : (
              <table className="w-full text-[13px] tabular-nums">
                <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr className="border-b">
                    <th className="px-4 py-2.5 font-medium">Night</th>
                    <th className="px-2 py-2.5 font-medium">Rooms expected</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium">Stop at</th>
                    <th className="px-4 py-2.5 text-right font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {data.nights.map((n) => {
                    const fill = Math.min(1, n.rooms_expected / data.capacity);
                    const active = night?.date === n.date;
                    return (
                      <tr
                        key={n.date}
                        onClick={() => choose(n.date)}
                        className={cn("cursor-pointer border-b last:border-0 transition-colors", active ? "bg-primary/[0.07]" : "hover:bg-muted/50")}
                      >
                        <td className="px-4 py-2.5">
                          <button type="button" className="whitespace-nowrap text-left font-medium text-foreground" onClick={() => choose(n.date)}>
                            {dayName(n.date)}
                          </button>
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-muted sm:block">
                              <div className="h-full rounded-full bg-primary" style={{ width: `${fill * 100}%` }} />
                            </div>
                            <span className="whitespace-nowrap text-muted-foreground">
                              {formatNumber(n.rooms_expected)}
                              <span className="hidden sm:inline"> of {formatNumber(data.capacity)}</span>
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right font-semibold text-foreground">{formatNumber(n.limit)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", LEVEL[levelOf(n.rooms_expected, data.capacity, levels)].className)}>
                            {LEVEL[levelOf(n.rooms_expected, data.capacity, levels)].label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
          <div className="border-t px-4 py-3">
              <NightLevelsSetting />
            </div>
        </Card>

        {night ? (
          <div id="night-detail" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold text-foreground">{dayName(night.date)}</h2>
            <ArrivalNightCard key={`${hotel}-${night.date}`} hotel={hotel} night={night.date} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
