"use client";

import { useMemo, useState } from "react";
import { CalendarRange, ChevronDown, Play, RefreshCw } from "lucide-react";
import { runM2 } from "@/lib/api";
import type { Hotel, M2Result } from "@/lib/types";
import { formatEuro, formatDate, formatNumber, formatPercent, formatSignedEuro } from "@/lib/format";
import { seasonBenchmark, seasonOfDate, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { AdornedInput } from "@/components/adorned-input";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M2DistributionChart } from "@/components/charts/m2-distribution-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/** "2016-08-15" -> "Mon 15 Aug", plus its warehouse season. */
function arrivalContext(isoDate: string): {
  label: string;
  season: Season;
} | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    label: `${get("weekday")} ${get("day")} ${get("month")}`,
    season: seasonOfDate(isoDate),
  };
}

export function M2GroupDecision({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [arrival, setArrival] = useState("2016-08-15");
  const [nights, setNights] = useState(3);
  const [rooms, setRooms] = useState(25);
  const [rateInput, setRateInput] = useState("100");
  const [pHighOverride, setPHighOverride] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [lastRun, setLastRun] = useState<M2Result | null>(null);
  // Whether the last run sent an individual-guest rate override.
  const [lastRunUsedOverride, setLastRunUsedOverride] = useState(false);

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rateTyped = Number(rateInput);
  const rate = Math.min(1000, Math.max(1, rateTyped));
  const rateClamped = Number.isFinite(rateTyped) && rate !== rateTyped;
  const rateValid = Number.isFinite(rateTyped) && rateTyped > 0;

  /* Live context for the arrival date and the group rate. */
  const arrivalInfo = useMemo(() => arrivalContext(arrival), [arrival]);
  const benchmark = arrivalInfo
    ? seasonBenchmark(hotel, arrivalInfo.season)
    : null;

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
    setLastRunUsedOverride(params.p_H != null);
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

  /* "Group is 32% below normal" — only when a rate and season are known. */
  const rateVsNormal = useMemo(() => {
    if (!benchmark || !rateValid) return null;
    const pct = (1 - rate / benchmark.adr) * 100;
    if (Math.abs(pct) < 0.5) return "Group matches your normal rate";
    const rounded = Math.round(Math.abs(pct));
    return pct > 0
      ? `Group is ${rounded}% below normal`
      : `Group is ${rounded}% above normal`;
  }, [benchmark, rate, rateValid]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* ── Control panel ────────────────────────────────────────── */}
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Group request</CardTitle>
          <CardDescription>Should we take this group?</CardDescription>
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
            {arrivalInfo ? (
              <div
                className="flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] text-muted-foreground"
                title="Season from the warehouse calendar: High is Jun–Aug, Shoulder is Mar–May and Sep–Oct, Low is Nov–Feb."
              >
                <CalendarRange className="size-3.5 shrink-0 text-primary" />
                <span className="whitespace-nowrap">{arrivalInfo.label}</span>
                <span aria-hidden="true" className="text-muted-foreground/50">
                  ·
                </span>
                <span className="whitespace-nowrap">
                  {arrivalInfo.season} season
                </span>
              </div>
            ) : null}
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
            <p className="text-xs text-muted-foreground">1–14 nights</p>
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
            <p className="text-xs text-muted-foreground">1–100 rooms</p>
            <p className="text-xs text-muted-foreground">
              {rooms} rooms × {nights} nights ={" "}
              <span className="font-medium tabular-nums text-foreground">
                {formatNumber(rooms * nights)}
              </span>{" "}
              room-nights
            </p>
          </div>

          <div className="space-y-2 border-t pt-5">
            <Label htmlFor="m2-rate">Group rate per night</Label>
            <AdornedInput
              id="m2-rate"
              adornment="€"
              type="number"
              min={1}
              max={1000}
              step={1}
              inputMode="decimal"
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">per room, per night</p>
            {rateClamped ? (
              <p className="text-xs text-muted-foreground">
                Group rate is capped at 1–1000 € per night — running {rate} €.
              </p>
            ) : null}
            {benchmark ? (
              <p className="text-xs text-muted-foreground">
                Your normal rate for these dates:{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {formatEuro(benchmark.adr, { decimals: 0 })}
                </span>{" "}
                ({arrivalInfo?.season}-season average at {hotel})
              </p>
            ) : null}
            {rateVsNormal ? (
              <p className="text-xs text-muted-foreground">{rateVsNormal}</p>
            ) : null}
          </div>

          {/* Advanced — the individual-guest rate override. */}
          <div className="space-y-2 border-t pt-5">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-sm font-medium text-foreground">
                Advanced
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  advancedOpen && "rotate-180",
                )}
              />
            </button>
            {advancedOpen ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="m2-ph">
                    Individual-guest rate
                    <span className="ml-1 font-normal text-muted-foreground/70">
                      (optional)
                    </span>
                  </Label>
                  {pHighOverride !== "" ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                      onClick={() => setPHighOverride("")}
                    >
                      Reset to season average
                    </button>
                  ) : null}
                </div>
                <AdornedInput
                  id="m2-ph"
                  adornment="€"
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  inputMode="decimal"
                  placeholder="Season average"
                  value={pHighOverride}
                  onChange={(e) => setPHighOverride(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {benchmark
                    ? `Leave empty to use the ${arrivalInfo?.season}-season average (${formatEuro(benchmark.adr, { decimals: 0 })})`
                    : "Leave empty to use the season average"}
                </p>
              </div>
            ) : null}
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={running || !hydrated || !arrival || !rateValid}
          >
            {running ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {running ? "Evaluating…" : "Evaluate this group"}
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
              Set the request and press Evaluate this group.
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
                      ? `Taking the group is expected to earn ${formatEuro(result.delta_revenue)} more than keeping these rooms for individual guests.`
                      : `Keeping these rooms for individual guests is expected to earn ${formatEuro(Math.abs(result.delta_revenue))} more than taking the group.`}
                  </p>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {result.accept
                    ? "Your group rate is at or above the "
                    : "Your group rate is below the "}
                  <span className="font-medium tabular-nums text-foreground">
                    {formatEuro(result.breakeven_rate, { decimals: 2 })}
                  </span>{" "}
                  minimum worth accepting — the rate at which taking the group
                  and holding the rooms for individual guests earn the same.
                </p>
              </CardContent>
            </Card>

            <StatGrid>
              <StatCard
                label="Revenue difference"
                value={formatSignedEuro(result.delta_revenue)}
                dominant
                tone={result.delta_revenue >= 0 ? "positive" : "negative"}
                sub="Group vs individual guests, all nights"
              />
              <StatCard
                label="Minimum rate worth accepting"
                value={formatEuro(result.breakeven_rate, { decimals: 2 })}
                sub="Below this, individual guests earn more"
              />
              <StatCard
                label="Rooms kept for individual guests"
                value={formatNumber(result.y_star, 1)}
                sub="The class-level threshold — with this fixed group, the revenue comparison decides"
              />
              <StatCard
                label="Rate used for individual guests"
                value={formatEuro(result.p_H, { decimals: 2 })}
                sub={
                  lastRunUsedOverride
                    ? "Your entered rate"
                    : `${result.season} season average`
                }
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>
                  Expected individual bookings on the arrival night
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    {formatDate(result.arrival_date)}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <M2DistributionChart result={result} />
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t pt-4 text-xs text-muted-foreground sm:grid-cols-3">
                  <span>
                    Expected demand:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.mu, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Typical swing (±):{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.sigma, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Rooms in hotel:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.capacity)}
                    </span>
                  </span>
                  <span>
                    Rooms you can spare:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.unprotected_capacity, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Individual-guest share:{" "}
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
