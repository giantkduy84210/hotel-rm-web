"use client";

import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { runM2 } from "@/lib/api";
import type { Hotel, M2Result } from "@/lib/types";
import { formatEuro, formatDate, formatNumber, formatPercent, formatSignedEuro } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M2DistributionChart } from "@/components/charts/m2-distribution-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* ── Control panel ────────────────────────────────────────── */}
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Group request</CardTitle>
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

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-nights">Nights</Label>
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                {nights}
              </span>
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

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-rooms">Rooms requested</Label>
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                {rooms}
              </span>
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

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-rate">Group rate (p_L)</Label>
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                {formatEuro(rate)}
              </span>
            </div>
            <Slider
              id="m2-rate"
              min={40}
              max={400}
              step={5}
              value={rate}
              onValueChange={(v) => setRate(typeof v === "number" ? v : v[0])}
            />
          </div>

          <div className="space-y-2 border-t pt-5">
            <Label htmlFor="m2-ph">
              Transient rate p_H override
              <span className="ml-1 font-normal text-muted-foreground/70">(optional)</span>
            </Label>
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
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={running || !hydrated || !arrival}
          >
            {running ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {running ? "Evaluating…" : "Evaluate decision"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── Results ──────────────────────────────────────────────── */}
      <div className="space-y-4">
        {!result && !running ? (
          <div className="rounded-xl border border-dashed bg-card p-6">
            <p className="text-sm font-medium text-foreground">
              No decision yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Set the request and press Evaluate decision.
            </p>
          </div>
        ) : null}

        {running ? (
          <>
            <Skeleton className="h-28 w-full rounded-xl" />
            <StatGridSkeleton cells={4} />
            <ChartSkeleton height={280} />
          </>
        ) : null}

        {result ? (
          <>
            {/* Decision */}
            <Card>
              <CardContent className="py-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Badge
                    variant={result.accept ? "success" : "destructive"}
                    className="h-7 px-3 text-[13px]"
                  >
                    {result.accept ? "Accept this group" : "Reject this group"}
                  </Badge>
                  <p className="text-[15px] font-medium text-foreground">
                    {result.accept
                      ? `${result.rooms} rooms fit inside ${formatNumber(result.unprotected_capacity, 1)} rooms of unprotected capacity.`
                      : `${result.rooms} rooms exceed ${formatNumber(result.unprotected_capacity, 1)} rooms of unprotected capacity.`}
                  </p>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Expected revenue difference, accepting vs rejecting:{" "}
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      result.delta_revenue >= 0 ? "text-up" : "text-down",
                    )}
                  >
                    {formatSignedEuro(result.delta_revenue)}
                  </span>{" "}
                  over {result.nights} nights.
                </p>
              </CardContent>
            </Card>

            <StatGrid>
              <StatCard
                label="Expected Δ revenue"
                value={formatSignedEuro(result.delta_revenue)}
                dominant
                tone={result.delta_revenue >= 0 ? "positive" : "negative"}
                sub="Accept vs reject, over all nights"
              />
              <StatCard
                label="Breakeven group rate"
                value={formatEuro(result.breakeven_rate, { decimals: 2 })}
                sub="Profitable at or above this rate"
              />
              <StatCard
                label="Protection level y*"
                value={formatNumber(result.y_star, 1)}
                sub="Rooms protected for transients"
              />
              <StatCard
                label="Transient rate p_H"
                value={formatEuro(result.p_H, { decimals: 2 })}
                sub={`${result.season} season average`}
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>
                  Transient demand distribution
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    {formatDate(result.arrival_date)}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <M2DistributionChart result={result} />
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t pt-4 text-xs text-muted-foreground sm:grid-cols-3">
                  <span>
                    μ (expected demand):{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.mu, 1)} rooms
                    </span>
                  </span>
                  <span>
                    σ (demand std):{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.sigma, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Capacity C:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.capacity)} rooms
                    </span>
                  </span>
                  <span>
                    Unprotected capacity:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.unprotected_capacity, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Transient share:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatPercent(result.transient_share * 100)}
                    </span>
                  </span>
                  <span>
                    Group revenue at stake:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.rooms * result.nights * result.p_L)}
                    </span>
                  </span>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
