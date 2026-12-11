"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchDashboard, fetchHotels, fetchOverview, runM1 } from "@/lib/api";
import type { Hotel, M1Params, M1Result, MonthAhead } from "@/lib/types";
import { formatNumber } from "@/lib/format";
import { averageNote, comingNext, nightLabel } from "@/lib/guidance";
import { NextStep } from "@/components/next-step";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { levelOf, useNightLevels } from "@/hooks/use-night-levels";
import { NightLevelsLink } from "@/components/night-levels-setting";
import { StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { ForecastChart } from "@/components/charts/forecast-chart";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToggleGroup } from "@/components/olap/toggle-group";

const HORIZONS = [
  { value: "7", label: "1 week" },
  { value: "14", label: "2 weeks" },
  { value: "28", label: "4 weeks" },
  { value: "56", label: "8 weeks" },
] as const;


export default function ForecastPage() {
  const { hotel, hydrated } = useSelectedHotel();
  const { levels } = useNightLevels();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [horizon, setHorizon] = useState(28);
  const [run, setRun] = useState<M1Result | null>(null);
  const result = run;
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [actuals, setActuals] = useState<{ date: string; rooms: number }[]>([]);
  const [lastYear, setLastYear] = useState<MonthAhead[] | undefined>(undefined);

  useEffect(() => {
    fetchHotels()
      .then(setHotels)
      .catch(() => setHotels([]));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    fetchDashboard(hotel)
      .then((data) => !cancelled && setActuals(data.occupancy))
      .catch(() => !cancelled && setActuals([]));
    fetchOverview(hotel, levels.full)
      .then((o) => !cancelled && setLastYear(o.months_ahead))
      .catch(() => !cancelled && setLastYear(undefined));
    return () => {
      cancelled = true;
    };
  }, [hotel, hydrated, levels.full]);

  /* Only the newest request may update the page. */
  const requestId = useRef(0);
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      const mine = ++requestId.current;
      setRunning(true);
      setRunError(null);
      const params: M1Params = { hotel, horizon, method: "auto" };
      runM1(params)
        .then((data) => {
          if (mine !== requestId.current) return;
          setRun(data);
          setRunning(false);
        })
        .catch((err: unknown) => {
          if (mine !== requestId.current) return;
          setRunError(err instanceof Error ? err.message : "The forecast could not be worked out.");
          setRun(null);
          setRunning(false);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [hydrated, hotel, horizon]);

  const capacity = hotels.find((h) => h.code === (result?.hotel ?? hotel))?.capacity;

  const nights = useMemo(
    () => (result && capacity ? result.forecast.map((p) => ({ date: p.date.slice(0, 10), rooms: Math.round(p.rooms), level: levelOf(p.rooms, capacity, levels) })) : []),
    [result, capacity, levels],
  );
  const fullCount = nights.filter((n) => n.level === "full").length;
  const stats = useMemo(() => {
    if (!result || result.forecast.length === 0) return null;
    const rooms = result.forecast.map((p) => p.rooms);
    const peakIdx = rooms.indexOf(Math.max(...rooms));
    return {
      avg: rooms.reduce((a, b) => a + b, 0) / rooms.length,
      peak: rooms[peakIdx],
      peakDate: result.forecast[peakIdx].date.slice(0, 10),
      first: result.forecast[0].date.slice(0, 10),
      last: result.forecast[result.forecast.length - 1].date.slice(0, 10),
    };
  }, [result]);
  const firstFull = nights.find((n) => n.level === "full")?.date ?? nights[0]?.date;
  const limitMonth = Number((firstFull ?? "2000-09").slice(5, 7));
  const share = (rooms: number) => (capacity ? `${Math.round((100 * rooms) / capacity)}%` : "");

  return (
    <div className="space-y-6">
      <PageHeader title="Forecast" subtitle="How many rooms will we sell in the coming weeks?" />

      <div className="grid items-start gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        {/* ── How far ahead ─────────────────────────────────────── */}
        <Card className="xl:sticky xl:top-20">
          <CardContent className="space-y-3">
            <p className="text-[13px] font-medium text-foreground">How far ahead</p>
            <ToggleGroup
              ariaLabel="How far ahead"
              options={HORIZONS.map((h) => ({ value: h.value, label: h.label }))}
              value={String(horizon)}
              onChange={(v) => setHorizon(Number(v))}
              className="w-full"
            />
            {stats ? (
              <p className="text-[13px] text-muted-foreground">
                {nightLabel(stats.first)} to {nightLabel(stats.last)}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          {runError ? <ErrorNote message={runError} /> : null}
          {!running && result ? <ResultWarnings warnings={result.warnings} /> : null}

          {running || !capacity ? (
            <StatGridSkeleton cells={3} />
          ) : result && stats ? (
            <>
              <StatGrid cols={3}>
                <StatCard plain label="Full nights" accent="blue" value={`${fullCount} of ${result.horizon}`} dominant highlight sub={`${levels.full}% of rooms or more`} />
                <StatCard plain label="Average per night" accent="green" value={formatNumber(stats.avg, 0)} sub={`${share(stats.avg)} of ${formatNumber(capacity)} rooms`} />
                <StatCard plain label="Busiest night" accent="violet" value={formatNumber(stats.peak, 0)} sub={`${nightLabel(stats.peakDate)} · ${share(stats.peak)} of rooms`} />
              </StatGrid>
              <NextStep next={comingNext(nights, capacity, limitMonth)} note={averageNote(nights, lastYear)} />
            </>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Rooms expected each night</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {running || !capacity ? (
                <ChartSkeleton height={360} />
              ) : result ? (
                <ForecastChart data={result.forecast} capacity={capacity} levels={levels} history={result.hotel === hotel ? actuals : []} />
              ) : (
                <div className="flex h-[320px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-center text-sm">
                  <p className="font-medium text-foreground">No forecast yet</p>
                  <p className="text-muted-foreground">Pick how far ahead to look.</p>
                </div>
              )}
              <NightLevelsLink />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
