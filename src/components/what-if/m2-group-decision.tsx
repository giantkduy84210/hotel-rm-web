"use client";

import { useState } from "react";
import { CheckCircle2, Play, RefreshCw, Scale, XCircle } from "lucide-react";
import { runM2 } from "@/lib/api";
import type { Hotel, M2Result } from "@/lib/types";
import { formatEuro, formatDate, formatNumber, formatPercent, formatSignedEuro } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { KpiCard } from "@/components/kpi-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, KpiGridSkeleton } from "@/components/loading";
import { M2DistributionChart } from "@/components/charts/m2-distribution-chart";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "cn";

export function M2GroupDecision({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [arrival, setArrival] = useState("2016-08-15");
  const [nights, setNights] = useState(3);
  const [rooms, setRooms] = useState(25);
  const [rate, setRate] = useState(100);
  const [pHighOverride, setPHighOverride] = useState("");

  const [lastRun, setLastRun] = useState<M2Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    setRunning(true);
    setError(null);
    const params: Parameters<typeof runM2>[0] = {
      hotel,
      arrival_date: arrival,
      nights,
      rooms,
      rate,
    };
    const pHigh = Number(pHighOverride);
    if (pHighOverride !== "" && Number.isFinite(pHigh) && pHigh > 0) {
      params.p_H = pHigh;
    }
    runM2(params)
      .then((data) => {
        setLastRun(data);
        setRunning(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Model run failed.");
        setLastRun(null);
        setRunning(false);
      });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-1 h-fit">
        <CardHeader>
          <CardTitle className="text-base">Group request</CardTitle>
          <CardDescription>
            A group offers to book rooms at a discounted rate
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Hotel</Label>
            <HotelSelect hotels={hotels} value={hotel} onChange={setHotel} className="w-full" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="m2-arrival">Arrival date</Label>
            <Input
              id="m2-arrival"
              type="date"
              value={arrival}
              min="2015-10-01"
              max="2017-08-31"
              onChange={(e) => setArrival(e.target.value)}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-nights">Nights</Label>
              <Badge variant="secondary" className="tabular-nums">
                {nights}
              </Badge>
            </div>
            <Slider
              id="m2-nights"
              min={1}
              max={14}
              step={1}
              value={nights}
              onValueChange={(v) => setNights(typeof v === "number" ? v : v[0])}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-rooms">Rooms requested</Label>
              <Badge variant="secondary" className="tabular-nums">
                {rooms}
              </Badge>
            </div>
            <Slider
              id="m2-rooms"
              min={1}
              max={100}
              step={1}
              value={rooms}
              onValueChange={(v) => setRooms(typeof v === "number" ? v : v[0])}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-rate">Group rate (p_L)</Label>
              <Badge variant="secondary" className="tabular-nums">
                {formatEuro(rate)}
              </Badge>
            </div>
            <Slider
              id="m2-rate"
              min={40}
              max={400}
              step={5}
              value={rate}
              onValueChange={(v) => setRate(typeof v === "number" ? v : v[0])}
            />
            <p className="text-xs text-muted-foreground">
              Must stay below the transient rate p_H.
            </p>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label htmlFor="m2-ph">Transient rate p_H override (optional)</Label>
            <Input
              id="m2-ph"
              type="number"
              min={1}
              max={1000}
              step={1}
              placeholder="Season average"
              value={pHighOverride}
              onChange={(e) => setPHighOverride(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty to use the {result?.season ?? "season"} average from the
              warehouse.
            </p>
          </div>

          <Button
            size="lg"
            className="h-12 w-full text-base font-semibold shadow-sm"
            onClick={run}
            disabled={running || !hydrated || !arrival}
          >
            {running ? (
              <RefreshCw className="size-5 animate-spin" />
            ) : (
              <Play className="size-5" />
            )}
            {running ? "Evaluating…" : "Evaluate decision"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-2">
        {!result && !running ? (
          <Card className="h-full">
            <CardContent className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 text-center">
              <Scale className="size-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                Set the group request on the left and press “Evaluate decision”.
              </p>
              <p className="max-w-md text-xs text-muted-foreground">
                M2 applies the Littlewood two-class rule: protect y* rooms for
                full-fare transient demand, then accept the group if it fits the
                unprotected remainder.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {result ? (
          <>
            <div
              className={cn(
                "flex items-start gap-5 rounded-xl border-2 p-6",
                result.accept
                  ? "border-emerald-500/50 bg-emerald-500/10"
                  : "border-red-500/50 bg-red-500/10",
              )}
            >
              {result.accept ? (
                <CheckCircle2 className="mt-1 size-12 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="mt-1 size-12 shrink-0 text-red-500" />
              )}
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <p
                    className={cn(
                      "text-2xl font-bold tracking-tight",
                      result.accept
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400",
                    )}
                  >
                    {result.accept ? "Accept the group" : "Reject the group"}
                  </p>
                  <Badge
                    className={cn(
                      "px-2.5 py-0.5 text-xs font-bold tracking-wider uppercase",
                      result.accept
                        ? "bg-emerald-500 text-white"
                        : "bg-red-500 text-white",
                    )}
                  >
                    {result.accept ? "Accept" : "Reject"}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {result.accept
                    ? `${result.rooms} rooms fit the unprotected capacity of ${result.unprotected_capacity.toFixed(1)} rooms/night (C − y*), so the group does not crowd out full-fare demand.`
                    : `${result.rooms} rooms exceed the unprotected capacity of ${result.unprotected_capacity.toFixed(1)} rooms/night (C − y*); the Littlewood rule protects rooms for higher-rate transient demand.`}{" "}
                  Expected revenue difference of accepting vs rejecting:{" "}
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      result.delta_revenue >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400",
                    )}
                  >
                    {formatSignedEuro(result.delta_revenue)}
                  </span>{" "}
                  over {result.nights} nights.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Expected Δ revenue"
                value={formatSignedEuro(result.delta_revenue)}
                sub="Accept vs reject, over all nights"
                hint="How much extra revenue accepting the group is expected to bring compared to saving the rooms for full-fare transient guests."
                icon={Scale}
                tone={result.delta_revenue >= 0 ? "positive" : "negative"}
              />
              <KpiCard
                title="Breakeven group rate"
                value={formatEuro(result.breakeven_rate, { decimals: 2 })}
                sub="Profitable at or above this rate"
                hint="The nightly group rate at which accepting and rejecting are equally good — negotiate up to this point."
                icon={CheckCircle2}
              />
              <KpiCard
                title="Protection level y*"
                value={formatNumber(result.y_star, 1)}
                sub="Rooms protected for transients"
                hint="Rooms held back for full-fare transient demand; the group can only use the capacity left over."
                icon={Scale}
              />
              <KpiCard
                title="Transient rate p_H"
                value={formatEuro(result.p_H, { decimals: 2 })}
                sub={`${result.season} season average`}
                hint="The full-fare (transient) average daily rate the hotel achieves in this season — the rate the protected rooms earn."
                icon={Play}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Transient demand distribution
                </CardTitle>
                <CardDescription>
                  D_H ~ N(μ, σ) for {formatDate(result.arrival_date)} — the group is
                  accepted when it fits C − y*, where the Littlewood ratio
                  p_L / p_H sets y*
                </CardDescription>
              </CardHeader>
              <CardContent>
                <M2DistributionChart result={result} />
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-3">
                  <span>
                    μ (expected demand):{" "}
                    <span className="font-medium text-foreground">
                      {formatNumber(result.mu, 1)} rooms
                    </span>
                  </span>
                  <span>
                    σ (demand std):{" "}
                    <span className="font-medium text-foreground">
                      {formatNumber(result.sigma, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Capacity C:{" "}
                    <span className="font-medium text-foreground">
                      {formatNumber(result.capacity)} rooms
                    </span>
                  </span>
                  <span>
                    Unprotected capacity:{" "}
                    <span className="font-medium text-foreground">
                      {formatNumber(result.unprotected_capacity, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Transient share:{" "}
                    <span className="font-medium text-foreground">
                      {formatPercent(result.transient_share * 100)}
                    </span>
                  </span>
                  <span>
                    Group revenue at stake:{" "}
                    <span className="font-medium text-foreground">
                      {formatEuro(result.rooms * result.nights * result.p_L)}
                    </span>
                  </span>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}

        {running ? (
          <>
            <Skeleton className="h-[130px] w-full rounded-xl" />
            <KpiGridSkeleton count={4} />
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Transient demand distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartSkeleton height={280} />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
