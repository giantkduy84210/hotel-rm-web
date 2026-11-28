"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { fetchBacktest, fetchHotels, runM1 } from "@/lib/api";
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
    <div className="space-y-6">
      <PageHeader
        title="Forecast"
        subtitle="M1 — demand forecast"
        actions={
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="w-full sm:w-[260px]"
          />
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* ── Control panel ──────────────────────────────────────── */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Forecast setup</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="horizon-slider">Horizon</Label>
                <span className="text-[13px] font-medium tabular-nums text-foreground">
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
            </div>

            <div className="space-y-2 border-t pt-5">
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
            </div>

            <Button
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
          </CardContent>
        </Card>

        {/* ── Results ────────────────────────────────────────────── */}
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
                sub="Selected by backtest"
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
                Set the horizon and method, then press Run forecast.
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
                <ForecastChart data={result.forecast} capacity={capacity} />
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
    </div>
  );
}
