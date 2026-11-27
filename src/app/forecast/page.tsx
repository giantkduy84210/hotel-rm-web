"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  Gauge,
  Play,
  RefreshCw,
  Trophy,
  TrendingUp,
} from "lucide-react";
import { fetchBacktest, fetchHotels, runM1 } from "@/lib/api";
import type { BacktestResponse, Hotel, M1Result } from "@/lib/types";
import { formatDate, formatNumber, methodLabel } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { KpiCard } from "@/components/kpi-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, KpiGridSkeleton, TableSkeleton } from "@/components/loading";
import { ForecastChart } from "@/components/charts/forecast-chart";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
    <div className="space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Demand forecast</h1>
          <p className="mt-1 text-sm text-muted-foreground">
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
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Forecast settings</CardTitle>
            <CardDescription>Nightly rooms sold for the coming weeks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="horizon-slider">Horizon</Label>
                <Badge variant="secondary" className="tabular-nums">
                  {horizon} days
                </Badge>
              </div>
              <Slider
                id="horizon-slider"
                min={7}
                max={56}
                step={1}
                value={horizon}
                onValueChange={(v) => setHorizon(typeof v === "number" ? v : v[0])}
              />
              <p className="text-xs text-muted-foreground">
                Forecast starts the day after the data window ends (Aug 31, 2017).
              </p>
            </div>

            <div className="space-y-2">
              <Label>Method</Label>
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
              <p className="text-xs text-muted-foreground">
                Auto picks the winner of the rolling backtest below.
              </p>
            </div>

            <Button
              size="lg"
              className="h-12 w-full text-base font-semibold shadow-sm"
              onClick={runForecast}
              disabled={running || !hydrated}
            >
              {running ? (
                <RefreshCw className="size-5 animate-spin" />
              ) : (
                <Play className="size-5" />
              )}
              {running ? "Forecasting…" : "Run forecast"}
            </Button>

            {runError ? <ErrorNote message={runError} /> : null}
          </CardContent>
        </Card>

        <div className="space-y-4 xl:col-span-3">
          {running ? (
            <KpiGridSkeleton />
          ) : result && stats ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Method used"
                value={methodLabel(result.method).split(" (")[0]}
                sub={`Auto selected from ${METHODS.length - 1} candidates`}
                hint="With the Auto method, the winner of the rolling backtest below is used for this forecast."
                icon={Gauge}
              />
              <KpiCard
                title="Total room-nights"
                value={formatNumber(result.total_rooms)}
                sub={`Across ${result.horizon} nights`}
                hint="Forecasted rooms sold per night, summed over the whole horizon."
                icon={CalendarRange}
              />
              <KpiCard
                title="Average per night"
                value={formatNumber(stats.avg, 1)}
                sub={capacity ? `Capacity ${formatNumber(capacity)} rooms` : undefined}
                hint="Mean forecasted rooms sold per night — compare with capacity to see how full the hotel runs."
                icon={TrendingUp}
              />
              <KpiCard
                title="Peak night"
                value={formatNumber(stats.peak, 1)}
                sub={formatDate(stats.peakDate)}
                hint="The busiest forecasted night — plan staffing and pricing around it."
                icon={Trophy}
              />
            </div>
          ) : (
            <Card className="border-dashed">
              <CardContent className="flex h-full min-h-[110px] flex-col items-center justify-center gap-1.5 py-6 text-center">
                <CalendarRange className="size-5 text-muted-foreground/50" />
                <p className="text-sm font-medium">
                  Ready to forecast the next {horizon} nights
                </p>
                <p className="text-xs text-muted-foreground">
                  Adjust the settings on the left, then press “Run forecast” —
                  results appear here.
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Forecasted nightly demand</CardTitle>
              <CardDescription>
                {result && stats
                  ? `${formatDate(stats.first)} – ${formatDate(stats.last)} · ${result.hotel}`
                  : "Run the model to see the forecast"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {running ? (
                <ChartSkeleton height={360} />
              ) : result ? (
                <ForecastChart data={result.forecast} capacity={capacity} />
              ) : (
                <div className="flex h-[360px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  No forecast yet — press “Run forecast” to generate one.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Backtest comparison</CardTitle>
          <CardDescription>
            Rolling one-month cut-offs, 28-day horizons
            {backtest?.n_cutoffs ? ` · ${backtest.n_cutoffs} cut-offs` : ""} —
            lower is better on every metric
          </CardDescription>
        </CardHeader>
        <CardContent>
          {backtestError ? (
            <ErrorNote message={backtestError} />
          ) : backtestLoading ? (
            <TableSkeleton rows={3} />
          ) : backtest?.metrics?.length ? (
            <div className="overflow-hidden rounded-lg border">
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
                        <TableCell className="font-medium">
                          <span className="flex items-center gap-2">
                            {methodLabel(row.method)}
                            {isWinner ? (
                              <Badge className="gap-1">
                                <Trophy className="size-3" />
                                Winner
                              </Badge>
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
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No stored backtest for this hotel. Run experiments/backtest_m1.py on
              the backend to populate it.
            </p>
          )}
          {backtest?.metrics?.length ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Sigma is the pooled forecast error standard deviation; M2 reuses it as
              the transient-demand volatility.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
