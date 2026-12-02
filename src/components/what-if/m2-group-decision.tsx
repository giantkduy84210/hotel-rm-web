"use client";

import { useCallback, useMemo, useState } from "react";
import { CalendarRange, Play, RefreshCw } from "lucide-react";
import { fetchM2Defaults, runM2 } from "@/lib/api";
import type { Hotel, M2Params, M2Result } from "@/lib/types";
import { formatEuro, formatDate, formatNumber } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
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

/** "2016-08-15" + 3 -> "Mon 15 Aug – Wed 17 Aug". */
function stayRange(isoDate: string, nights: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || nights < 1) return null;
  const start = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start);
  end.setDate(end.getDate() + nights - 1);
  const sameYear = start.getFullYear() === end.getFullYear();
  const fmt = (d: Date) => {
    const parts = new Intl.DateTimeFormat("en", {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(sameYear ? {} : { year: "numeric" }),
    }).formatToParts(d);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "";
    return `${get("weekday")} ${get("day")} ${get("month")}${
      sameYear ? "" : ` ${get("year")}`
    }`;
  };
  const startLabel = fmt(start);
  const endLabel = fmt(end);
  return start.getTime() === end.getTime()
    ? startLabel
    : `${startLabel} – ${endLabel}`;
}

export function M2GroupDecision({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();

  const [arrival, setArrival] = useState("2017-08-15");
  const [nights, setNights] = useState(3);
  const [rooms, setRooms] = useState(25);
  const [rateInput, setRateInput] = useState("100");
  const [pHighOverride, setPHighOverride] = useState("");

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

  const forecastDefaults = useAnalytic(
    hotel,
    hydrated,
    useCallback((h: string) => fetchM2Defaults(h, arrival), [arrival]),
  );
  const stay = stayRange(arrival, nights);

  /* The model rejects p_L >= p_H. Check against the value it will actually
     use: the override when valid, otherwise the forecast default. */
  const overrideTyped = Number(pHighOverride);
  const overrideValid =
    pHighOverride !== "" && Number.isFinite(overrideTyped) && overrideTyped > 0;
  const pHEffective = overrideValid
    ? overrideTyped
    : (forecastDefaults.data?.p_H ?? null);
  const rateTooHigh =
    rateValid && pHEffective != null && rate >= pHEffective;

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
            <Label htmlFor="m2-arrival">Arrival date</Label>
            <Input
              id="m2-arrival"
              type="date"
              value={arrival}
              min="2015-10-01"
              max={forecastDefaults.data?.max_arrival_date ?? "2017-08-31"}
              onChange={(e) => setArrival(e.target.value)}
            />
            {stay ? (
              <div
                className="flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] text-muted-foreground"
                title="Arrival night through the last night of the stay."
              >
                <CalendarRange className="size-3.5 shrink-0 text-primary" />
                <span className="whitespace-nowrap">{stay}</span>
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
            ) : rateTooHigh ? (
              <p className="text-xs font-medium text-warn-ink">
                The group rate must be below the non-group rate
                {pHEffective != null
                  ? ` (${formatEuro(pHEffective, { decimals: 2 })})`
                  : ""}
                .
              </p>
            ) : null}
            <div className="space-y-2 border-t pt-4">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="m2-ph">
                  Non-group rate{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                {pHighOverride !== "" ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-primary-ink underline-offset-2 hover:underline"
                    onClick={() => setPHighOverride("")}
                  >
                    Reset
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
                  ? forecastDefaults.data
                    ? `Using the ${forecastDefaults.data.month_name} non-group rate (${formatEuro(
                        forecastDefaults.data.p_H,
                        { decimals: 2 },
                      )})`
                    : "Using the model's month non-group rate"
                  : overrideValid
                    ? `Using your ${formatEuro(overrideTyped, { decimals: 2 })} instead`
                    : "Enter a rate, or clear the field to use the default."}
              </p>
            </div>
          </div>

          {/* Read-only forecast inputs — what the model will use for demand. */}
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs font-semibold text-foreground">
              Forecast inputs
            </p>
            {forecastDefaults.loading ? (
              <p className="mt-2 text-xs text-muted-foreground">Loading…</p>
            ) : forecastDefaults.error ? (
              <p className="mt-2 text-xs font-medium text-warn-ink">
                Forecast inputs unavailable — the model will compute them at
                run time.
              </p>
            ) : forecastDefaults.data ? (
              <dl className="mt-2 space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">
                    Expected demand
                  </dt>
                  <dd className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground">
                    {formatNumber(forecastDefaults.data.mu, 1)} rooms
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">
                    Forecast error
                    <span className="block text-[11px]">
                      {forecastDefaults.data.sigma_source === "backtest"
                        ? "Holt–Winters backtest pooled error"
                        : "Fallback error — no stored backtest"}
                    </span>
                  </dt>
                  <dd className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground">
                    {formatNumber(forecastDefaults.data.sigma, 1)} rooms
                  </dd>
                </div>
              </dl>
            ) : null}
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={running || !hydrated || !arrival || !rateValid || rateTooHigh}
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
              <CardContent>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Badge
                    variant={result.accept ? "success" : "destructive"}
                    className="h-7 px-3 text-[13px]"
                  >
                    {result.accept ? "Accept this group" : "Reject this group"}
                  </Badge>
                  <p className="text-[15px] font-medium text-foreground">
                    {result.accept
                      ? "Taking the group earns more than holding the rooms."
                      : "Holding the rooms earns more than taking the group."}
                  </p>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-primary/20 bg-primary/[0.06] p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      Expected gain from{" "}
                      {result.accept ? "accepting" : "rejecting"}
                    </p>
                    <p className="mt-1 text-[26px] font-semibold tabular-nums text-primary-ink">
                      {formatEuro(Math.abs(result.delta_revenue))}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      vs {result.accept ? "rejecting" : "accepting"}, over{" "}
                      {formatNumber(result.nights)}{" "}
                      {result.nights === 1 ? "night" : "nights"}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      Breakeven group rate
                    </p>
                    <p className="mt-1 text-[26px] font-semibold tabular-nums text-foreground">
                      {formatEuro(result.breakeven_rate, { decimals: 2 })}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {Math.abs(result.p_L - result.breakeven_rate) < 0.005
                        ? `Offered ${formatEuro(result.p_L, {
                            decimals: 2,
                          })} — at breakeven`
                        : `Offered ${formatEuro(result.p_L, {
                            decimals: 2,
                          })} — ${formatEuro(
                            Math.abs(result.p_L - result.breakeven_rate),
                            { decimals: 2 },
                          )} ${result.accept ? "above" : "below"} breakeven`}
                    </p>
                  </div>
                </div>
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
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
