"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { fetchBacktest, fetchHotels, runM1 } from "@/lib/api";
import type { BacktestResponse, Hotel, M1Result } from "@/lib/types";
import { formatDate, formatNumber, methodLabel } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { LedgerCell, LedgerStrip } from "@/components/ledger";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading } from "@/components/section-heading";
import { ChartSkeleton, LedgerSkeleton, TableSkeleton } from "@/components/loading";
import { ForecastChart } from "@/components/charts/forecast-chart";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

const METHODS: { value: string; label: string }[] = [
  { value: "auto", label: "Auto — backtest winner" },
  { value: "holt_winters", label: "Holt-Winters (additive, s=7)" },
  { value: "snaive7", label: "Seasonal naive (s=7)" },
  { value: "yoy_snaive364", label: "YoY seasonal naive (364)" },
];

export default function ForecastPage() {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [horizon, setHorizon] = useState(28);
  const [method, setMethod] = useState("auto");

  const [run, setRun] = useState<M1Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = run && run.hotel === hotel ? run : null;
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const [backtest, setBacktest] = useState<BacktestResponse | null>(null);
  const [backtestLoading, setBacktestLoading] = useState(true);
  const [backtestError, setBacktestError] = useState<string | null>(null);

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
    <div className="space-y-12">
      {/* ── Document header ─────────────────────────────────────── */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold tracking-tight text-ink">
            Demand forecast
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-secondary">
            M1 — Holt-Winters and seasonal-naive baselines competing on the same
            rolling backtest. Set the horizon and press Run.
          </p>
        </div>
        <HotelSelect
          hotels={hotels}
          value={hotel}
          onChange={setHotel}
          className="w-full sm:w-[260px]"
        />
      </header>

      <SectionHeading
        number="01"
        title="Forecast"
        description="Nightly rooms sold for the coming weeks, projected from the day after the data window ends (Aug 31, 2017)"
        aside={
          result && stats ? (
            <span className="font-mono text-[11px] tracking-wide">
              {formatDate(stats.first)} – {formatDate(stats.last)} · {result.hotel}
            </span>
          ) : (
            "No forecast on the desk yet"
          )
        }
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* ── Control rail ──────────────────────────────────────── */}
        <aside className="desk-panel h-fit space-y-7 p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="horizon-slider" className="text-[13px]">
                Horizon
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
                {horizon} days
              </span>
            </div>
            <Slider
              id="horizon-slider"
              min={7}
              max={56}
              step={1}
              value={horizon}
              onValueChange={(v) => setHorizon(typeof v === "number" ? v : v[0])}
            />
            <p className="text-[12px] leading-relaxed text-ink-secondary">
              Forecast starts the day after the data window ends (Aug 31, 2017).
            </p>
          </div>

          <div className="space-y-2 border-t border-hairline pt-5">
            <Label className="text-[13px]">Method</Label>
            <Select value={method} onValueChange={(v) => setMethod(String(v))}>
              <SelectTrigger className="w-full" aria-label="Forecast method">
                <SelectValue placeholder="Method" />
              </SelectTrigger>
              <SelectContent>
                {METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[12px] leading-relaxed text-ink-secondary">
              Auto picks the winner of the rolling backtest below.
            </p>
          </div>

          <Button
            variant="brass"
            size="lg"
            className="w-full"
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

          {runError ? <ErrorNote message={runError} /> : null}
        </aside>

        {/* ── Results ────────────────────────────────────────────── */}
        <div className="space-y-10">
          {running ? (
            <LedgerSkeleton cells={4} />
          ) : result && stats ? (
            <LedgerStrip>
              <LedgerCell
                label="Total room-nights"
                value={formatNumber(result.total_rooms)}
                dominant
                sub={`Across ${result.horizon} nights`}
                hint="Forecasted rooms sold per night, summed over the whole horizon."
              />
              <LedgerCell
                label="Method used"
                value={methodLabel(result.method).split(" (")[0]}
                sub={`Auto selected from ${METHODS.length - 1} candidates`}
                hint="With the Auto method, the winner of the rolling backtest below is used for this forecast."
              />
              <LedgerCell
                label="Average per night"
                value={formatNumber(stats.avg, 1)}
                sub={capacity ? `Capacity ${formatNumber(capacity)} rooms` : undefined}
                hint="Mean forecasted rooms sold per night — compare with capacity to see how full the hotel runs."
                sparkline={result.forecast.map((p) => p.rooms)}
              />
              <LedgerCell
                label="Peak night"
                value={formatNumber(stats.peak, 1)}
                sub={formatDate(stats.peakDate)}
                hint="The busiest forecasted night — plan staffing and pricing around it."
              />
            </LedgerStrip>
          ) : (
            <div className="flex flex-col items-start gap-1 border-t border-hairline-strong pt-6">
              <p className="font-display text-[18px] font-medium text-ink">
                Ready to forecast the next {horizon} nights
              </p>
              <p className="text-[13px] text-ink-secondary">
                Set the horizon and method on the left, then press “Run forecast” —
                the ledger fills in here.
              </p>
            </div>
          )}

          <div>
            {running ? (
              <ChartSkeleton height={360} />
            ) : result ? (
              <ForecastChart data={result.forecast} capacity={capacity} />
            ) : (
              <div className="flex h-[320px] items-center justify-center border-y border-dashed border-hairline-strong text-[13px] text-ink-secondary">
                Nothing charted yet — press “Run forecast” to draw the coming
                nights.
              </div>
            )}
          </div>

          {/* ── Backtest ─────────────────────────────────────────── */}
          <div>
            <h2 className="font-display text-[18px] font-semibold tracking-tight text-ink">
              Backtest comparison
            </h2>
            <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
              Rolling one-month cut-offs, 28-day horizons
              {backtest?.n_cutoffs ? ` · ${backtest.n_cutoffs} cut-offs` : ""} —
              lower is better on every metric
            </p>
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
                                  isWinner && "text-ink",
                                )}
                              >
                                {methodLabel(row.method)}
                              </span>
                              {isWinner ? (
                                <span className="font-mono text-[10px] font-medium tracking-[0.08em] text-brass">
                                  ● BEST
                                </span>
                              ) : null}
                            </span>
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono tabular-nums",
                              isWinner && "font-semibold",
                            )}
                          >
                            {formatNumber(row.MAE, 2)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono tabular-nums",
                              isWinner && "font-semibold",
                            )}
                          >
                            {formatNumber(row.RMSE, 2)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono tabular-nums",
                              isWinner && "font-semibold",
                            )}
                          >
                            {(row.WAPE * 100).toFixed(1)}%
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono tabular-nums",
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
                <p className="mt-3 text-[12px] text-ink-secondary">
                  Sigma is the pooled forecast error standard deviation; M2 reuses it as
                  the transient-demand volatility.
                </p>
              </>
            ) : (
              <p className="py-8 text-center text-[13px] text-ink-secondary">
                No stored backtest for this hotel. Run experiments/backtest_m1.py on
                the backend to populate it.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
