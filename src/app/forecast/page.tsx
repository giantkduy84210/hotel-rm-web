"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { fetchBacktest, fetchDashboard, fetchHotels, runM1 } from "@/lib/api";
import type { BacktestResponse, Hotel, M1Params, M1Result } from "@/lib/types";
import { formatDate, formatNumber, methodLabel } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { ProgressFill, StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { ChartSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/loading";
import { ForecastChart } from "@/components/charts/forecast-chart";
import { BacktestChart } from "@/components/charts/backtest-chart";
import { Badge } from "@/components/ui/badge";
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

  // the forecast re-runs by itself on every change, so there is no stale state to show
  const result = run;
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
        setLastRunParams(params);
        setRunning(false);
      })
      .catch((err: unknown) => {
        if (mine !== requestId.current) return;
        setRunError(err instanceof Error ? err.message : "Forecast failed.");
        setRun(null);
        setLastRunParams(null);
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

          <div className="space-y-2 border-t pt-4">
            <Label className="text-xs text-muted-foreground">Method</Label>
            <div
              role="radiogroup"
              aria-label="Forecast method"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1"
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
                      "group relative flex h-full flex-col overflow-hidden rounded-xl border p-3 text-left transition-all duration-300",
                      "hover:-translate-y-0.5 hover:shadow-pop active:scale-[0.98]",
                      active
                        ? "border-primary bg-primary/[0.06] shadow-card ring-1 ring-primary/30"
                        : "border-border hover:border-primary/40",
                      m.recommended && !active && "border-amber-300/70 bg-gradient-to-br from-amber-50/60 to-transparent dark:from-amber-500/10",
                    )}
                  >
                    <span className="flex w-full items-center gap-2.5 text-[13px] font-semibold text-foreground">
                      <span className="leading-snug">{m.name}</span>
                      {m.recommended ? (
                        <span className="rounded-full border border-amber-400/60 px-1.5 py-px text-[9px] font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-300">
                          Best fit
                        </span>
                      ) : null}
                      {active ? (
                        <span className="ml-auto flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground animate-in zoom-in-50 duration-300">
                          <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-2 block text-xs leading-snug text-muted-foreground">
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

      <div className="min-w-0 space-y-4">
          {!running && result ? (
            <ResultWarnings warnings={result.warnings} />
          ) : null}

          {running ? (
            <StatGridSkeleton cells={4} />
          ) : result && stats ? (
            <StatGrid>
              <StatCard
                label="Total room-nights"
                accent="blue"
                count={{ value: result.total_rooms, format: (n) => formatNumber(n) }}
                value={formatNumber(result.total_rooms)}
                dominant
                highlight
                sub={`Across ${result.horizon} nights`}
              />
              <StatCard
                label="Method used"
                accent="amber"
                value={methodLabel(result.method).split(" (")[0].replace("-", "\u2011")}
                sub={lastRunParams?.method === "auto" ? "Selected by backtest" : "Your selection"}
              />
              <StatCard
                label="Average per night"
                accent="green"
                count={{ value: stats.avg, format: (n) => formatNumber(n, 1) }}
                value={formatNumber(stats.avg, 1)}
                progress={capacity ? Math.min(100, (stats.avg / capacity) * 100) : undefined}
                sub={capacity ? `Capacity ${formatNumber(capacity)} rooms` : undefined}
              />
              <StatCard
                label="Peak night"
                accent="violet"
                count={{ value: stats.peak, format: (n) => formatNumber(n, 1) }}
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
                    Pick a length and method — the forecast follows.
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
                            <TableRow key={row.method} className="transition-colors hover:bg-muted/50">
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
                                    <ProgressFill
                                      pct={Math.max(4, (row.WAPE / backtestMaxWape) * 100)}
                                      className={isWinner ? "bg-primary" : "bg-muted-foreground/50"}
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
    </div>
  );
}
