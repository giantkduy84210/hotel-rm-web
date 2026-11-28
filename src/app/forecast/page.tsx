"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { fetchBacktest, fetchDashboard, fetchHotels, runM1 } from "@/lib/api";
import type { BacktestResponse, Hotel, M1Result } from "@/lib/types";
import { formatDate, formatNumber, methodLabel } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/loading";
import { ForecastChart } from "@/components/charts/forecast-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ToggleGroup } from "@/components/olap/toggle-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

const HORIZONS = [
  { value: "7", label: "1 week" },
  { value: "14", label: "2 weeks" },
  { value: "28", label: "4 weeks" },
  { value: "56", label: "8 weeks" },
] as const;

const METHODS: { value: string; name: string; desc: string }[] = [
  { value: "auto", name: "Recommended", desc: "Best scorer on this hotel's history" },
  { value: "holt_winters", name: "Holt-Winters", desc: "Level, trend and weekly pattern" },
  { value: "snaive7", name: "Seasonal naive", desc: "Repeats last week's pattern" },
  { value: "yoy_snaive364", name: "Same week last year", desc: "Repeats last year's matching week" },
];

export default function ForecastPage() {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  // Free-form horizon: presets write it, the days input edits it, runs clamp it.
  const [horizonInput, setHorizonInput] = useState("28");
  const horizon = Math.max(1, Math.min(56, Math.round(Number(horizonInput) || 28)));
  // Visible when the typed value gets clamped (e.g. 100 -> 56), instead of
  // silently running a different horizon than the one on screen.
  const horizonTyped = Number(horizonInput);
  const horizonClamped =
    horizonInput !== "" &&
    Number.isFinite(horizonTyped) &&
    Math.round(horizonTyped) !== horizon;
  const [method, setMethod] = useState("auto");

  const [run, setRun] = useState<M1Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = run && run.hotel === hotel ? run : null;
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const [backtest, setBacktest] = useState<BacktestResponse | null>(null);
  const [backtestLoading, setBacktestLoading] = useState(true);
  const [backtestError, setBacktestError] = useState<string | null>(null);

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
    void (async () => {
      setBacktestLoading(true);
      setBacktestError(null);
      try {
        const data = await fetchBacktest(hotel);
        if (cancelled) return;
        setBacktest(data);
        setBacktestLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setBacktestError(
          err instanceof Error ? err.message : "Failed to load backtest results.",
        );
        setBacktestLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, hydrated]);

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

  const runForecast = () => {
    setRunning(true);
    setRunError(null);
    runM1({ hotel, horizon, method })
      .then((data) => {
        setRun(data);
        setRunning(false);
      })
      .catch((err: unknown) => {
        setRunError(err instanceof Error ? err.message : "Forecast failed.");
        setRun(null);
        setRunning(false);
      });
  };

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

  const capacity = hotels.find((h) => h.code === hotel)?.capacity;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Forecast"
        subtitle="How many rooms will we sell in the coming weeks?"
        actions={
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="w-full sm:w-[260px]"
          />
        }
      />

      {/* ── Controls: horizon row, then method row ──────────────── */}
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">
                Forecast horizon
              </Label>
              <div className="flex flex-wrap items-center gap-3">
                <ToggleGroup
                  ariaLabel="Forecast horizon"
                  options={HORIZONS.map((h) => ({ value: h.value, label: h.label }))}
                  value={String(horizon)}
                  onChange={(v) => setHorizonInput(v)}
                  className="w-fit"
                />
                <span className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={56}
                    value={horizonInput}
                    onChange={(e) => setHorizonInput(e.target.value)}
                    aria-label="Forecast horizon in days"
                    className="h-9 w-[72px] rounded-lg border border-input bg-background px-2.5 text-center text-[13px] font-medium tabular-nums text-foreground outline-none focus-visible:border-primary"
                  />
                  <span className="text-xs text-muted-foreground">days</span>
                </span>
              </div>
              {horizonClamped ? (
                <p className="text-xs font-medium text-warn">
                  Forecast length is capped at 1–56 days — running{" "}
                  {horizon} {horizon === 1 ? "day" : "days"}.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">1–56 days</p>
              )}
            </div>

            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={runForecast}
              disabled={running || !hydrated}
            >
              {running ? (
                <RefreshCw className="size-4 animate-spin" />
              ) : (
                <Play className="size-4" />
              )}
              {running ? "Forecasting…" : "Run forecast"}
            </Button>
          </div>

          <div className="space-y-2 border-t pt-4">
            <Label className="text-xs text-muted-foreground">Method</Label>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {METHODS.map((m) => {
                const active = method === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMethod(m.value)}
                    className={cn(
                      "rounded-lg border p-2.5 text-left transition-colors",
                      active
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/60",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          active ? "bg-primary" : "bg-muted-foreground/30",
                        )}
                      />
                      {m.name}
                    </span>
                    <span className="mt-0.5 block pl-3.5 text-xs leading-snug text-muted-foreground">
                      {m.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {runError ? <ErrorNote message={runError} /> : null}
        </CardContent>
      </Card>

      <div className="space-y-4">
          {running ? (
            <StatGridSkeleton cells={4} />
          ) : result && stats ? (
            <StatGrid>
              <StatCard
                label="Total room-nights"
                value={formatNumber(result.total_rooms)}
                dominant
                sub={`Across ${result.horizon} nights`}
              />
              <StatCard
                label="Method used"
                value={methodLabel(result.method).split(" (")[0]}
                sub={method === "auto" ? "Selected by backtest" : "Your selection"}
              />
              <StatCard
                label="Average per night"
                value={formatNumber(stats.avg, 1)}
                sub={capacity ? `Capacity ${formatNumber(capacity)} rooms` : undefined}
                sparkline={result.forecast.map((p) => p.rooms)}
              />
              <StatCard
                label="Peak night"
                value={formatNumber(stats.peak, 1)}
                sub={formatDate(stats.peakDate)}
              />
            </StatGrid>
          ) : (
            <div className="rounded-xl border border-dashed bg-card p-6">
              <p className="text-sm font-medium text-foreground">
                No forecast yet
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Pick a horizon, then press Run forecast.
              </p>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>
                Forecast
                {result && stats ? (
                  <span className="ml-2 text-[13px] font-normal tabular-nums text-muted-foreground">
                    {formatDate(stats.first)} – {formatDate(stats.last)} · {result.hotel}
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
                  history={actuals}
                />
              ) : (
                <div className="flex h-[320px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  No forecast yet.
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Backtest comparison</CardTitle>
            </CardHeader>
            <CardContent>
              {backtestError ? (
                <ErrorNote message={backtestError} />
              ) : backtestLoading ? (
                <TableSkeleton rows={3} />
              ) : backtest?.metrics?.length ? (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Method</TableHead>
                        <TableHead className="text-right">MAE (rooms)</TableHead>
                        <TableHead className="text-right">RMSE (rooms)</TableHead>
                        <TableHead className="text-right">WAPE</TableHead>
                        <TableHead className="text-right">Pooled sigma</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {backtest.metrics.map((row) => {
                        const isWinner = row.method === backtest.winner;
                        return (
                          <TableRow key={row.method}>
                            <TableCell>
                              <span className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "font-medium",
                                    isWinner && "text-foreground",
                                  )}
                                >
                                  {methodLabel(row.method)}
                                </span>
                                {isWinner ? (
                                  <Badge variant="success">BEST</Badge>
                                ) : null}
                              </span>
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right tabular-nums",
                                isWinner && "font-semibold",
                              )}
                            >
                              {formatNumber(row.MAE, 2)}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right tabular-nums",
                                isWinner && "font-semibold",
                              )}
                            >
                              {formatNumber(row.RMSE, 2)}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right tabular-nums",
                                isWinner && "font-semibold",
                              )}
                            >
                              {(row.WAPE * 100).toFixed(1)}%
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right tabular-nums",
                                isWinner && "font-semibold",
                              )}
                            >
                              {formatNumber(row.sigma_pooled, 2)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Lower is better · {backtest.n_cutoffs} rolling cut-offs
                  </p>
                </>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No stored backtest for this hotel.
                </p>
              )}
            </CardContent>
          </Card>
      </div>
    </div>
  );
}
