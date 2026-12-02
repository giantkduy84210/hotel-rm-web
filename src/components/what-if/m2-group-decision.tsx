"use client";

import { useMemo, useState } from "react";
import { CalendarRange, ChevronDown, Play, RefreshCw } from "lucide-react";
import { fetchMonthlySummary, runM2 } from "@/lib/api";
import type { Hotel, M2Params, M2Result } from "@/lib/types";
import { formatEuro, formatDate, formatNumber, formatPercent } from "@/lib/format";
import { monthLabel, monthNameOfDate } from "@/lib/months";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { HotelSelect } from "@/components/hotel-select";
import { AdornedInput } from "@/components/adorned-input";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { StaleResultNote } from "@/components/stale-result-note";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "cn";

/** "2016-08-15" -> "Mon 15 Aug", plus its month of year. */
function arrivalContext(isoDate: string): {
  label: string;
  month: number;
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
    month: monthNameOfDate(isoDate),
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
  const [lastRunParams, setLastRunParams] = useState<M2Params | null>(null);
  // Whether the last run sent a non-group rate override.
  const [lastRunUsedOverride, setLastRunUsedOverride] = useState(false);

  // Keep the old result visible when an input changes, but mark it stale.
  const result = lastRun;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* The two sides of the comparison, in revenue terms. The backend returns
     the group revenue implicitly (rooms × nights × rate) and the difference;
     non-group revenue is the other side of that difference. */
  const groupRevenue = result
    ? result.rooms * result.nights * result.p_L
    : null;
  const individualRevenue =
    groupRevenue != null && result
      ? groupRevenue - result.delta_revenue
      : null;

  /* A group cannot request more rooms than the hotel has. The model itself
     takes any positive room count, so the form enforces the physical bound
     and says so when the stored value had to be clamped. */
  const hotelCapacity =
    hotels.find((h) => h.code === hotel)?.capacity ?? 200;
  const roomCount = Math.min(hotelCapacity, Math.max(1, rooms));
  const roomsClamped = rooms !== roomCount;

  const rateTyped = Number(rateInput);
  const rate = Math.min(1000, Math.max(1, rateTyped));
  const rateClamped = Number.isFinite(rateTyped) && rate !== rateTyped;
  const rateValid = Number.isFinite(rateTyped) && rateTyped > 0;

  /* The exact request the form would send now. Same shape/order as the
     snapshot stored when a run succeeds, so the comparison is stable. */
  const currentParams = useMemo<M2Params>(() => {
    const params: M2Params = {
      hotel,
      arrival_date: arrival,
      nights,
      rooms: roomCount,
      rate,
    };
    const pHigh = Number(pHighOverride);
    if (pHighOverride !== "" && Number.isFinite(pHigh) && pHigh > 0) {
      params.p_H = pHigh;
    }
    return params;
  }, [hotel, arrival, nights, roomCount, rate, pHighOverride]);

  const inputsDirty =
    lastRunParams != null &&
    JSON.stringify(lastRunParams) !== JSON.stringify(currentParams);

  /* Live context for the arrival month and the group rate — fetched once
     per hotel, read for the month the arrival date falls in. */
  const monthly = useAnalytic(hotel, hydrated, fetchMonthlySummary);
  const arrivalInfo = useMemo(() => arrivalContext(arrival), [arrival]);
  const benchmark = arrivalInfo
    ? (monthly.data?.rows.find((r) => r.month === arrivalInfo.month) ?? null)
    : null;
  /* p_H is the mean kept non-group booking rate for the arrival month. */
  const nonGroupRate =
    benchmark?.non_group_adr ?? benchmark?.avg_adr ?? null;

  const run = () => {
    setRunning(true);
    setError(null);
    const params = currentParams;
    setLastRunUsedOverride(params.p_H != null);
    runM2(params)
      .then((data) => {
        setLastRun(data);
        setLastRunParams(params);
        setRunning(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Model run failed.");
        setLastRun(null);
        setLastRunParams(null);
        setRunning(false);
      });
  };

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
                title="The month of year the group arrives in."
              >
                <CalendarRange className="size-3.5 shrink-0 text-primary" />
                <span className="whitespace-nowrap">{arrivalInfo.label}</span>
              </div>
            ) : null}
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="m2-nights">Nights</Label>
              <span className="flex items-center gap-1.5">
                <input
                  id="m2-nights"
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  value={nights}
                  onChange={(e) => {
                    if (e.target.value === "") return;
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      setNights(Math.min(30, Math.max(1, Math.round(v))));
                    }
                  }}
                  aria-label="Nights"
                  className="h-8 w-16 rounded-lg border border-input bg-background px-2 text-right text-[13px] font-medium tabular-nums text-foreground outline-none focus-visible:border-primary"
                />
                <span className="text-xs text-muted-foreground">nights</span>
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              1–30 nights — the model&apos;s limit.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="m2-rooms">Rooms requested</Label>
              <span className="flex items-center gap-1.5">
                <input
                  id="m2-rooms"
                  type="number"
                  min={1}
                  max={hotelCapacity}
                  step={1}
                  value={rooms}
                  onChange={(e) => {
                    if (e.target.value === "") return;
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      setRooms(Math.max(1, Math.round(v)));
                    }
                  }}
                  aria-label="Rooms requested"
                  aria-invalid={roomsClamped}
                  className="h-8 w-16 rounded-lg border border-input bg-background px-2 text-right text-[13px] font-medium tabular-nums text-foreground outline-none focus-visible:border-primary"
                />
                <span className="text-xs text-muted-foreground">rooms</span>
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              1–{hotelCapacity} rooms — estimated capacity (max rooms sold; the
              source paper says both hotels have more than 200 rooms).
            </p>
            {roomsClamped ? (
              <p className="text-xs font-medium text-warn-ink">
                The group is capped at {hotelCapacity} rooms — running{" "}
                {roomCount}.
              </p>
            ) : null}
            <div className="rounded-lg border border-primary/20 bg-primary/[0.06] px-3 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="whitespace-nowrap text-[11px] text-muted-foreground">
                  {roomCount} rooms × {nights} nights
                </span>
                <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-primary-ink">
                  {formatNumber(roomCount * nights)} room-nights
                </span>
              </div>
            </div>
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
              aria-invalid={rateClamped || !rateValid}
            />
            <p className="text-xs text-muted-foreground">per room, per night</p>
            {!rateValid ? (
              <p className="text-xs font-medium text-warn-ink">
                Enter a group rate between €1 and €1,000 per night.
              </p>
            ) : rateClamped ? (
              <p className="text-xs font-medium text-warn-ink">
                Group rate is capped at €1–€1,000 per night — running €{rate}.
              </p>
            ) : null}
            {benchmark ? (
              <div className="rounded-lg border border-primary/20 bg-primary/[0.06] px-3 py-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    {monthLabel(benchmark.month)} non-group rate
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium leading-none text-muted-foreground"
                              aria-label="How the benchmark is computed"
                            >
                              i
                            </button>
                          }
                        />
                        <TooltipContent
                          side="top"
                          className="max-w-[260px] text-xs leading-relaxed"
                        >
                          Mean kept non-group booking rate over the 26-month
                          window (
                          {formatEuro(nonGroupRate, { decimals: 2 })}). The
                          model uses this month non-group rate.
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </span>
                  <span className="text-[13px] font-semibold tabular-nums text-foreground">
                    {formatEuro(nonGroupRate, { decimals: 2 })}
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Advanced — the non-group rate override. */}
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
                  <Label htmlFor="m2-ph" className="flex items-center gap-1.5">
                    Non-group rate
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium leading-none text-muted-foreground"
                              aria-label="What the non-group rate is"
                            >
                              i
                            </button>
                          }
                        />
                        <TooltipContent
                          side="top"
                          className="max-w-[260px] text-xs leading-relaxed"
                        >
                          The rate the group&apos;s rooms would otherwise earn
                          from non-group guests. Empty uses the{" "}
                          {benchmark ? monthLabel(benchmark.month) : "month"}{" "}
                          non-group rate — the mean kept non-group booking rate
                          over the 26-month window
                          {nonGroupRate != null
                            ? ` (${formatEuro(nonGroupRate, { decimals: 2 })})`
                            : ""}
                          . Override it only with better evidence for these
                          dates (an event, competitor pressure).
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </Label>
                  {pHighOverride !== "" ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-primary-ink underline-offset-2 hover:underline"
                      onClick={() => setPHighOverride("")}
                    >
                      Reset to non-group rate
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
                  placeholder="Month non-group rate"
                  value={pHighOverride}
                  onChange={(e) => setPHighOverride(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {pHighOverride === ""
                    ? benchmark
                      ? `Using the ${monthLabel(benchmark.month)} non-group rate (${formatEuro(nonGroupRate, { decimals: 2 })})`
                      : "Using the month's non-group rate"
                    : Number.isFinite(Number(pHighOverride)) &&
                        Number(pHighOverride) > 0
                      ? `Using your ${formatEuro(Number(pHighOverride), { decimals: 0 })} instead`
                      : "Enter a rate, or reset to the non-group rate."}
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

        {!running && result && inputsDirty ? <StaleResultNote /> : null}
        {!running && result ? (
          <ResultWarnings warnings={result.warnings} />
        ) : null}

        {!running && result ? (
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
                      ? `Taking the group is expected to earn ${formatEuro(result.delta_revenue)} more than keeping these rooms for non-group guests.`
                      : `Keeping these rooms for non-group guests is expected to earn ${formatEuro(Math.abs(result.delta_revenue))} more than taking the group.`}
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
                  and holding the rooms for non-group guests{" "}
                  {result.accept ? "earns the same" : "earn the same"}.
                </p>
              </CardContent>
            </Card>

            <StatGrid cols={3}>
              <StatCard
                label="Group revenue at stake"
                value={groupRevenue != null ? formatEuro(groupRevenue) : "—"}
                sub={`${formatNumber(result.rooms)} rooms × ${formatNumber(
                  result.nights,
                )} nights × ${formatEuro(result.p_L, { decimals: 2 })}`}
              />
              <StatCard
                label="Non-group revenue expected"
                value={
                  individualRevenue != null
                    ? formatEuro(individualRevenue)
                    : "—"
                }
                sub="If the rooms are held for non-group guests"
              />
              <StatCard
                label="Non-group rate used"
                value={formatEuro(result.p_H, { decimals: 2 })}
                sub={
                  lastRunUsedOverride
                    ? "Your entered rate"
                    : `${result.month_name} non-group rate`
                }
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>
                  Expected non-group bookings on the arrival night
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    {formatDate(result.arrival_date)}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <M2DistributionChart result={result} />
                <p className="mt-2 text-xs text-muted-foreground">
                  Expected non-group demand on the arrival night; the dashed
                  lines mark expected demand, rooms kept, and estimated hotel
                  capacity. Rooms in hotel is a lower-bound estimate (max rooms
                  sold; the source paper says both hotels have more than 200
                  rooms).
                </p>
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t pt-4 text-xs text-muted-foreground sm:grid-cols-3">
                  <span>
                    Forecast error σ (1σ):{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.sigma, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Non-group share:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatPercent(result.transient_share * 100)}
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
