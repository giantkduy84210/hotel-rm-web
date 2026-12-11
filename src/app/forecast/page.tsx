"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { fetchDashboard, fetchHotels, runM1 } from "@/lib/api";
import type { Hotel, M1Params, M1Result } from "@/lib/types";
import { formatDate, formatNumber } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useNightLevels } from "@/hooks/use-night-levels";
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
import { Label } from "@/components/ui/label";
import { ToggleGroup } from "@/components/olap/toggle-group";
import { cn } from "cn";

const HORIZONS = [
  { value: "7", label: "1 week" },
  { value: "14", label: "2 weeks" },
  { value: "28", label: "4 weeks" },
  { value: "56", label: "8 weeks" },
] as const;


/** Add whole days to a YYYY-MM-DD string without timezone drift. */
function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;
}

export default function ForecastPage() {
  const { hotel, hydrated } = useSelectedHotel();
  const { levels } = useNightLevels();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  // Free-form horizon: presets write it, the days input edits it, runs clamp it.
  const [horizonInput, setHorizonInput] = useState("28");
  const horizon = Math.max(1, Math.min(56, Math.round(Number(horizonInput) || 28)));
  // Visible when the typed value gets clamped (e.g. 100 -> 56), instead of
  // silently running a different horizon than the one on screen.
  const horizonTyped = Number(horizonInput);
  const horizonInvalid =
    horizonInput.trim() === "" ||
    !Number.isFinite(horizonTyped) ||
    horizonTyped < 1;
  const horizonCapped = !horizonInvalid && horizonTyped > 56;
  const horizonClamped =
    !horizonInvalid && horizonTyped !== horizon;
  const method = "auto";

  const [run, setRun] = useState<M1Result | null>(null);

  // the forecast re-runs by itself on every change, so there is no stale state to show
  const result = run;
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  /* Actual nightly rooms sold — the run of past nights the forecast chart
     shows leading into the forecast window. Same occupancy the dashboard
     reads; a failure just drops the history, never the forecast. */
  const [actuals, setActuals] = useState<{ date: string; rooms: number }[]>([]);

  useEffect(() => {
    fetchHotels()
      .then(setHotels)
      .catch(() => setHotels([]));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    fetchDashboard(hotel)
      .then((data) => {
        if (cancelled) return;
        setActuals(data.occupancy);
      })
      .catch(() => {
        if (!cancelled) setActuals([]);
      });
    return () => {
      cancelled = true;
    };
  }, [hotel, hydrated]);

  /* Only the newest request may update the page: with auto-run, a slow
     earlier response must not overwrite a newer forecast. */
  const requestId = useRef(0);
  const runForecast = () => {
    const mine = ++requestId.current;
    setRunning(true);
    setRunError(null);
    const params: M1Params = { hotel, horizon, method };
    runM1(params)
      .then((data) => {
        if (mine !== requestId.current) return;
        setRun(data);
        setRunning(false);
      })
      .catch((err: unknown) => {
        if (mine !== requestId.current) return;
        setRunError(err instanceof Error ? err.message : "Forecast failed.");
        setRun(null);
        setRunning(false);
      });
  };

  /* The forecast shows as soon as the page opens and follows every change of
     length or method (short delay so typing a length does not fire a run per
     keystroke). The button stays for a manual re-run. */
  useEffect(() => {
    if (!hydrated || horizonInvalid) return;
    const timer = setTimeout(runForecast, 350);
    return () => clearTimeout(timer);
    // runForecast only reads the three values listed here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, horizonInvalid, hotel, horizon, method]);

  const stats = useMemo(() => {
    if (!result || result.forecast.length === 0) return null;
    const rooms = result.forecast.map((p) => p.rooms);
    const total = rooms.reduce((a, b) => a + b, 0);
    const peakIdx = rooms.indexOf(Math.max(...rooms));
    return {
      avg: total / rooms.length,
      peak: rooms[peakIdx],
      peakDate: result.forecast[peakIdx].date,
      first: result.forecast[0].date,
      last: result.forecast[result.forecast.length - 1].date,
    };
  }, [result]);

  const capacity = hotels.find((h) => h.code === (result?.hotel ?? hotel))?.capacity;

  /* Live preview of the window the next run will cover: the night after the
     last recorded night, `horizon` nights long. */
  const forecastWindow = useMemo(() => {
    const last = actuals.at(-1)?.date;
    if (!last || horizonInvalid) return null;
    const start = addDays(last.slice(0, 10), 1);
    const end = addDays(start, horizon - 1);
    return `${formatDate(start)} – ${formatDate(end)}`;
  }, [actuals, horizon, horizonInvalid]);


  return (
    <div className="space-y-6">
      <PageHeader
        title="Forecast"
        subtitle="How many rooms will we sell in the coming weeks?"
      />

      <div className="grid items-start gap-6 xl:grid-cols-[324px_minmax(0,1fr)]">
      {/* ── Controls (left, stays in view while scrolling) ──────── */}
      <Card className="xl:sticky xl:top-20">
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">
              Forecast length
            </Label>
            <div className="flex flex-wrap items-center gap-3">
              <ToggleGroup
                ariaLabel="Forecast length preset"
                options={HORIZONS.map((h) => ({ value: h.value, label: h.label }))}
                value={String(horizon)}
                onChange={(v) => setHorizonInput(v)}
                className="w-full"
              />
              <span className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="One night fewer"
                  onClick={() => setHorizonInput(String(Math.max(1, horizon - 1)))}
                  className="flex size-9 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-all hover:border-primary/50 hover:text-primary active:scale-90"
                >
                  <Minus className="size-3.5" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={56}
                  value={horizonInput}
                  onChange={(e) => setHorizonInput(e.target.value)}
                  aria-label="Forecast length in nights"
                  aria-invalid={horizonInvalid}
                  className="h-9 w-[72px] rounded-lg border border-input bg-background px-2.5 text-center text-[13px] font-medium tabular-nums text-foreground outline-none focus-visible:border-primary"
                />
                <button
                  type="button"
                  aria-label="One night more"
                  onClick={() => setHorizonInput(String(Math.min(56, horizon + 1)))}
                  className="flex size-9 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-all hover:border-primary/50 hover:text-primary active:scale-90"
                >
                  <Plus className="size-3.5" />
                </button>
                <span className="text-xs text-muted-foreground">nights</span>
              </span>
              {forecastWindow ? (
                <p
                  key={forecastWindow}
                  className={cn(
                    "flex w-full items-center justify-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-50 to-transparent px-3 py-1.5 text-[13px] font-medium tabular-nums text-foreground animate-in fade-in zoom-in-95 duration-300 dark:from-amber-500/10",
                    running && "animate-pulse",
                  )}
                >
                  {forecastWindow}
                  {running ? (
                    <span className="text-[11px] font-normal text-muted-foreground">updating…</span>
                  ) : null}
                </p>
              ) : null}
            </div>
            {horizonInvalid ? (
              <p className="text-xs font-medium text-warn-ink">
                Enter a forecast length of at least 1 night.
              </p>
            ) : horizonCapped ? (
              <p className="text-xs font-medium text-warn-ink">
                Forecast length is capped at 56 nights — running {horizon}{" "}
                nights.
              </p>
            ) : horizonClamped ? (
              <p className="text-xs font-medium text-warn-ink">
                Whole nights only — forecast length is rounded to {horizon}{" "}
                nights.
              </p>
            ) : null}
          </div>

          {runError ? <ErrorNote message={runError} /> : null}
        </CardContent>
      </Card>

      <div className="min-w-0 space-y-4">
          {!running && result ? (
            <ResultWarnings warnings={result.warnings} />
          ) : null}

          {running ? (
            <StatGridSkeleton cells={3} />
          ) : result && stats ? (
            <>
            <StatGrid cols={3}>
              <StatCard
                label="Nights nearly full"
                accent="blue"
                value={capacity ? `${result.forecast.filter((p) => p.rooms >= (levels.full / 100) * capacity).length} of ${result.horizon}` : "—"}
                dominant
                highlight
                sub={`${levels.full}% of rooms or more. These are expected rooms, an average view: a night can still fill up when this says busy.`}
              />
              <StatCard
                label="Rooms sold per night"
                accent="green"
                count={{ value: stats.avg, format: (n) => formatNumber(n, 0) }}
                value={formatNumber(stats.avg, 0)}
                progress={capacity ? Math.min(100, (stats.avg / capacity) * 100) : undefined}
                sub={capacity ? `Capacity ${formatNumber(capacity)} rooms` : undefined}
              />
              <StatCard
                label="Busiest night"
                accent="violet"
                count={{ value: stats.peak, format: (n) => formatNumber(n, 0) }}
                value={formatNumber(stats.peak, 0)}
                sub={formatDate(stats.peakDate)}
              />
            </StatGrid>
            <NightLevelsLink />
            </>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>
                Forecast
                {result && stats ? (
                  <span className="ml-2 text-[13px] font-normal tabular-nums text-muted-foreground">
                    {formatDate(stats.first)} – {formatDate(stats.last)}
                  </span>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {running ? (
                <ChartSkeleton height={360} />
              ) : result ? (
                <ForecastChart
                  data={result.forecast}
                  capacity={capacity}
                  history={result.hotel === hotel ? actuals : []}
                />
              ) : (
                <div className="flex h-[320px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-center text-sm">
                  <p className="font-medium text-foreground">No forecast yet</p>
                  <p className="text-muted-foreground">
                    Pick a length and method — the forecast follows.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

      </div>
      </div>
    </div>
  );
}
