"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, RefreshCw, Star } from "lucide-react";
import { fetchBacktest, fetchDashboard, fetchHotels, runM1 } from "@/lib/api";
import type { BacktestResponse, Hotel, M1Params, M1Result } from "@/lib/types";
import { formatDate, formatNumber, methodLabel } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { StaleResultNote } from "@/components/stale-result-note";
import { ChartSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/loading";
import { ForecastChart } from "@/components/charts/forecast-chart";
import { BacktestChart } from "@/components/charts/backtest-chart";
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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

const METHODS: {
  value: string;
  name: string;
  desc: string;
  recommended?: boolean;
}[] = [
  { value: "auto", name: "Recommended", desc: "Best scorer on this hotel's history", recommended: true },
  { value: "holt_winters", name: "Holt-Winters", desc: "Level, trend and weekly pattern" },
  { value: "snaive7", name: "Repeat last week", desc: "Copies the same weekday pattern from the previous week" },
  { value: "yoy_snaive364", name: "Same week last year", desc: "Repeats last year's matching week" },
];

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
  const [method, setMethod] = useState("auto");

  const [run, setRun] = useState<M1Result | null>(null);
  const [lastRunParams, setLastRunParams] = useState<M1Params | null>(null);

  /* Keep the old result visible when an input changes, but mark it stale.
     The snapshot is the exact request that produced the result. */
  const result = run;
  const currentParams = useMemo<M1Params>(
    () => ({ hotel, horizon, method }),
    [hotel, horizon, method],
  );
  const inputsDirty =
    lastRunParams != null &&
    JSON.stringify(lastRunParams) !== JSON.stringify(currentParams);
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
    const params: M1Params = { hotel, horizon, method };
    runM1(params)
      .then((data) => {
        setRun(data);
        setLastRunParams(params);
        setRunning(false);
      })
      .catch((err: unknown) => {
        setRunError(err instanceof Error ? err.message : "Forecast failed.");
        setRun(null);
        setLastRunParams(null);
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

  const backtestMaxWape = Math.max(
    0.0001,
    ...(backtest?.metrics ?? []).map((m) => m.WAPE),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Forecast"
        subtitle="How many rooms will we sell in the coming weeks?"
      />

      {/* ── Controls: length row, method row, then run ──────────── */}
      <Card>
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
                className="w-fit"
              />
              <span className="flex items-center gap-1.5">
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
                <span className="text-xs text-muted-foreground">nights</span>
              </span>
              {forecastWindow ? (
                <p className="ml-auto text-[13px] font-medium tabular-nums text-foreground">
                  {forecastWindow}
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

          <div className="space-y-2 border-t pt-4">
            <Label className="text-xs text-muted-foreground">Method</Label>
            <div
              role="radiogroup"
              aria-label="Forecast method"
              className="grid grid-cols-2 gap-2 md:grid-cols-4"
            >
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
                      "flex h-full flex-col rounded-lg border p-2.5 text-left transition-colors",
                      active
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/60",
                    )}
                  >
                    <span className="flex w-full items-start gap-2 text-[13px] font-medium text-foreground">
                      <span
                        className={cn(
                          "mt-[5px] size-2 shrink-0 rounded-full",
                          active ? "bg-primary" : "bg-muted-foreground/30",
                        )}
                      />
                      <span className="leading-snug">{m.name}</span>
                      {m.recommended ? (
                        <Star
                          aria-hidden="true"
                          className="ml-auto size-3.5 shrink-0 fill-warn text-warn"
                        />
                      ) : null}
                    </span>
                    <span className="mt-1 block pl-4 text-xs leading-snug text-muted-foreground">
                      {m.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end border-t pt-4">
            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={runForecast}
              disabled={running || !hydrated || horizonInvalid}
            >
              {running ? (
                <RefreshCw className="size-4 animate-spin" />
              ) : (
                <Play className="size-4" />
              )}
              {running ? "Forecasting…" : "Run forecast"}
            </Button>
          </div>

          {runError ? <ErrorNote message={runError} /> : null}
        </CardContent>
      </Card>

      <div className="space-y-4">
          {!running && result && inputsDirty ? (
            <StaleResultNote />
          ) : null}
          {!running && result ? (
            <ResultWarnings warnings={result.warnings} />
          ) : null}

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
                sub={lastRunParams?.method === "auto" ? "Selected by backtest" : "Your selection"}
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
                    Pick a length and method, then press Run forecast.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                Backtest comparison
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium leading-none text-muted-foreground"
                          aria-label="How the backtest is evaluated"
                        >
                          i
                        </button>
                      }
                    />
                    <TooltipContent
                      side="top"
                      className="block max-w-[460px] px-4 py-3 text-[13px] leading-relaxed"
                    >
                      <p className="text-[13px] font-semibold text-background">
                        How the backtest is scored
                      </p>
                      <p className="mt-1 text-background/80">
                        At each of {backtest?.n_cutoffs ?? "several"} monthly
                        cut-offs, every method forecasts the next 28 nights
                        using only the nights before that cut-off. Lower is
                        better on every metric.
                      </p>
                      <dl className="mt-2.5 space-y-1.5">
                        <div>
                          <dt className="inline font-semibold text-background">MAE</dt>
                          <dd className="ml-1.5 inline text-background/80">
                            average absolute miss per night, in rooms.
                          </dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-background">RMSE</dt>
                          <dd className="ml-1.5 inline text-background/80">
                            square root of the mean squared miss; penalises
                            large misses more than MAE.
                          </dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-background">WAPE</dt>
                          <dd className="ml-1.5 inline text-background/80">
                            total absolute error ÷ total rooms demanded — a
                            scale-free percentage.
                          </dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-background">
                            Error spread
                          </dt>
                          <dd className="ml-1.5 inline text-background/80">
                            pooled standard deviation of the errors — the σ
                            handed to the group and overbooking models.
                          </dd>
                        </div>
                      </dl>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {backtestError ? (
                <ErrorNote message={backtestError} />
              ) : backtestLoading ? (
                <TableSkeleton rows={3} />
              ) : backtest?.metrics?.length ? (
                <>
                  <BacktestChart
                    data={backtest.metrics}
                    winner={backtest.winner}
                  />
                  <div className="mt-5">
                    <Table scrollLabel="Backtest WAPE table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Method</TableHead>
                          <TableHead className="text-right">WAPE</TableHead>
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
                                <span className="flex items-center justify-end gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-muted"
                                  >
                                    <span
                                      className={cn(
                                        "block h-full rounded-full",
                                        isWinner
                                          ? "bg-primary"
                                          : "bg-muted-foreground/50",
                                      )}
                                      style={{
                                        width: `${Math.max(
                                          4,
                                          (row.WAPE / backtestMaxWape) * 100,
                                        )}%`,
                                      }}
                                    />
                                  </span>
                                  <span>{(row.WAPE * 100).toFixed(1)}%</span>
                                </span>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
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
