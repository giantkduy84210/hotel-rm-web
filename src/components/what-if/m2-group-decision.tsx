"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchM2Curve, fetchM2Defaults, runM2 } from "@/lib/api";
import type { Hotel, M2Curve, M2Params, M2Result } from "@/lib/types";
import { groupVerdict } from "@/lib/group-verdict";
import { lastNight, stayRange } from "@/lib/stay";
import { TriangleAlert } from "lucide-react";
import { formatEuro, formatDate, formatNumber } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { AdornedInput } from "@/components/adorned-input";
import { Stepper } from "@/components/what-if/fields";
import { cn } from "cn";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { ChartSkeleton } from "@/components/loading";
import { M2BreakevenCurve } from "@/components/charts/m2-breakeven-curve";
import { M2DistributionChart } from "@/components/charts/m2-distribution-chart";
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
import { StatCard, StatGrid } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";

export function M2GroupDecision({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();

  const [arrival, setArrival] = useState("2017-08-31");
  const [nights, setNights] = useState(3);
  const [rooms, setRooms] = useState(25);
  const [rateInput, setRateInput] = useState("100");
  const [pHighOverride, setPHighOverride] = useState("");

  const [lastRun, setLastRun] = useState<M2Result | null>(null);
  const [lastRunParams, setLastRunParams] = useState<M2Params | null>(null);
  const [curve, setCurve] = useState<M2Curve | null>(null);
  // Shown instead of a model run when the offer is at or above the individual rate.
  const [aboveNote, setAboveNote] = useState<{
    rate: number;
    pH: number;
    monthName: string;
    key: string;
  } | null>(null);

  // Keep the old result visible when an input changes, but mark it stale.
  const result = lastRun;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Group revenue is rooms × nights × rate. Taking the block displaces
     non-group guests: that displaced revenue is what the difference Δ is
     measured against (Δ = group revenue − displaced revenue). */
  const groupRevenue = result
    ? result.rooms * result.nights * result.p_L
    : null;
  const displacedRevenue =
    groupRevenue != null && result
      ? groupRevenue - result.delta_revenue
      : null;

  /* A group cannot request more rooms than the hotel has. */
  const hotelCapacity =
    hotels.find((h) => h.code === hotel)?.capacity ?? 200;
  const roomCount = Math.min(hotelCapacity, Math.max(1, rooms));
  const roomsClamped = rooms !== roomCount;

  const rateTyped = Number(rateInput);
  const rate = Math.min(1000, Math.max(1, rateTyped));
  const rateClamped = Number.isFinite(rateTyped) && rate !== rateTyped;
  const rateValid = Number.isFinite(rateTyped) && rateTyped > 0;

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

  const forecastDefaults = useAnalytic(
    hotel,
    hydrated,
    useCallback((h: string) => fetchM2Defaults(h, arrival), [arrival]),
  );
  const stay = stayRange(arrival, nights);
  const end = lastNight(arrival, nights);
  const stayWarning =
    end != null && end > "2017-08-31"
      ? "This stay runs past the data, which ends on 31 Aug 2017."
      : end != null && end.slice(0, 7) !== arrival.slice(0, 7)
        ? "This stay crosses into another month."
        : null;

  const overrideTyped = Number(pHighOverride);
  const overrideValid =
    pHighOverride !== "" && Number.isFinite(overrideTyped) && overrideTyped > 0;
  const pHEffective = overrideValid
    ? overrideTyped
    : (forecastDefaults.data?.p_H ?? null);
  /* At or above the individual rate there is nothing to weigh: a block that
     pays what an individual guest would pay can never lose to holding the
     rooms. The model only prices discounts, so say so here instead. */
  const rateAtOrAboveIndividual =
    rateValid && pHEffective != null && rate >= pHEffective;

  /* The "minimum rate by group size" curve for the run just made. */
  useEffect(() => {
    if (!lastRun || !lastRunParams) return;
    let cancelled = false;
    fetchM2Curve(lastRunParams.hotel, lastRunParams.arrival_date, lastRunParams.p_H)
      .then((c) => {
        if (!cancelled) setCurve(c);
      })
      .catch(() => {
        if (!cancelled) setCurve(null);
      });
    return () => {
      cancelled = true;
    };
  }, [lastRun, lastRunParams]);

  const requestId = useRef(0);
  const run = () => {
    setError(null);
    if (rateAtOrAboveIndividual && pHEffective != null) {
      // the model only prices discounts; at or above the individual rate the
      // answer is always "accept", so say so without a run
      setAboveNote({
        rate,
        pH: pHEffective,
        monthName: forecastDefaults.data?.month_name ?? "month",
        key: JSON.stringify(currentParams),
      });
      setLastRun(null);
      setLastRunParams(null);
      setCurve(null);
      return;
    }
    setAboveNote(null);
    setRunning(true);
    const mine = ++requestId.current;
    const params = currentParams;
    runM2(params)
      .then((data) => {
        if (mine !== requestId.current) return;
        setLastRun(data);
        setLastRunParams(params);
        setRunning(false);
      })
      .catch((err: unknown) => {
        if (mine !== requestId.current) return;
        setError(err instanceof Error ? err.message : "Model run failed.");
        setLastRun(null);
        setLastRunParams(null);
        setCurve(null);
        setRunning(false);
      });
  };

  /* The answer follows every change of the offer (short delay so dragging a
     slider does not fire a run per pixel). */
  useEffect(() => {
    if (!hydrated || !arrival || !rateValid || forecastDefaults.loading) return;
    const timer = setTimeout(run, 600);
    return () => clearTimeout(timer);
    // run only reads currentParams and the individual rate
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, arrival, rateValid, forecastDefaults.loading, forecastDefaults.data, currentParams]);

  const verdict = result
    ? groupVerdict(result.p_L, result.breakeven_rate, result.p_H)
    : null;
  const gap = result ? Math.abs(result.p_L - result.breakeven_rate) : 0;
  const tightness =
    result && result.capacity > 0 ? result.mu / result.capacity : null;
  return (
    <div className="space-y-4">
      {/* ── The request: one bar, answer right below ────────────── */}
      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.55fr_1fr_1.1fr]">
            <div className="rounded-xl border bg-muted/30 p-4 flex flex-col gap-3 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="m2-arrival" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Arrival date
                  </Label>
                  <Input
                    id="m2-arrival"
                    type="date"
                    value={arrival}
                    min="2015-10-01"
                    max={forecastDefaults.data?.max_arrival_date ?? "2017-08-31"}
                    onChange={(e) => setArrival(e.target.value)}
                    className="h-10 bg-background font-medium"
                  />
                </div>
                <Stepper
                  stacked
                  id="m2-nights"
                  label="Nights"
                  unit="nights"
                  value={nights}
                  min={1}
                  max={30}
                  onChange={setNights}
                />
              </div>
              {stay ? (
                <p className="mt-auto flex items-baseline justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-[13px] tabular-nums">
                  <span className="text-muted-foreground">Stay</span>
                  <b className="font-semibold text-foreground">{stay}</b>
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border bg-muted/30 p-4 flex flex-col gap-3 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <Stepper
                stacked
                id="m2-rooms"
                label="Rooms"
                unit="rooms"
                value={rooms}
                min={1}
                max={hotelCapacity}
                invalid={roomsClamped}
                onChange={setRooms}
              />
              <p className="mt-auto flex items-baseline justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-[13px] tabular-nums">
                <span className="text-muted-foreground">
                  {roomCount} × {nights}
                </span>
                <b className="whitespace-nowrap font-semibold text-foreground">
                  {formatNumber(roomCount * nights)}&nbsp;room‑nights
                </b>
              </p>
              {roomsClamped ? (
                <p className="text-xs font-medium text-warn-ink">
                  Capped at {hotelCapacity} rooms — running {roomCount}.
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border bg-muted/30 p-4 flex flex-col gap-3 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <Label htmlFor="m2-rate" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Rate per room per night
              </Label>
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
                className="[&_input]:h-10 [&_input]:bg-background [&_input]:text-base [&_input]:font-semibold"
              />
              {!rateValid ? (
                <p className="text-xs font-medium text-warn-ink">
                  Enter a rate between €1 and €1,000.
                </p>
              ) : rateClamped ? (
                <p className="text-xs font-medium text-warn-ink">
                  Capped at €1–€1,000 — running €{rate}.
                </p>
              ) : forecastDefaults.data ? (
                <button
                  type="button"
                  onClick={() =>
                    setRateInput(String(Math.round(forecastDefaults.data!.p_H)))
                  }
                  className="group/ind mt-auto flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-left text-[13px] text-foreground transition-all hover:border-primary/50 hover:shadow-card active:scale-[0.98]"
                >
                  <span>
                    Individual{" "}
                    <b className="font-semibold tabular-nums">
                      {formatEuro(forecastDefaults.data.p_H, { decimals: 0 })}
                    </b>{" "}
                    <span className="text-muted-foreground">
                      in {forecastDefaults.data.month_name}
                    </span>
                  </span>
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary-ink transition-colors group-hover/ind:bg-primary group-hover/ind:text-primary-foreground">
                    Use
                  </span>
                </button>
              ) : null}
            </div>
          </div>

          <details className="rounded-lg border bg-muted/30 w-fit min-w-[180px]">
            <summary className="cursor-pointer select-none px-3 py-2.5 text-xs font-semibold text-foreground">
              Advanced
            </summary>
            <div className="divide-y border-t">
              <div className="space-y-2 px-3 py-3">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="m2-ph">Individual-guest rate</Label>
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
                  placeholder={
                    forecastDefaults.data
                      ? forecastDefaults.data.p_H.toFixed(2)
                      : "Month average"
                  }
                  value={pHighOverride}
                  onChange={(e) => setPHighOverride(e.target.value)}
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {pHighOverride === ""
                    ? `Leave empty to use the ${
                        forecastDefaults.data?.month_name ?? "month"
                      } average.`
                    : overrideValid
                      ? "Using your rate instead of the average."
                      : "Enter a rate, or clear the field."}
                </p>
              </div>

              <div className="px-3 py-3">
                <p className="mb-2 text-xs font-semibold text-foreground">
                  Demand forecast used
                </p>
                {forecastDefaults.loading ? (
                  <p className="text-xs text-muted-foreground">Loading…</p>
                ) : forecastDefaults.error ? (
                  <p className="text-xs font-medium text-warn-ink">
                    Unavailable — computed at run time.
                  </p>
                ) : forecastDefaults.data ? (
                  <dl className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <dt>
                        <span className="block text-[13px] text-foreground">
                          Expected demand
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          Individual guests, arrival night
                        </span>
                      </dt>
                      <dd className="shrink-0 text-[13px] font-semibold tabular-nums">
                        {formatNumber(forecastDefaults.data.mu, 1)} rooms
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt>
                        <span className="block text-[13px] text-foreground">
                          Forecast error
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {forecastDefaults.data.sigma_source === "backtest"
                            ? "Holt–Winters backtest"
                            : "Fallback — no stored backtest"}
                        </span>
                      </dt>
                      <dd className="shrink-0 text-[13px] font-semibold tabular-nums">
                        ±{formatNumber(forecastDefaults.data.sigma, 1)} rooms
                      </dd>
                    </div>
                  </dl>
                ) : null}
              </div>
            </div>
          </details>
          {stayWarning ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                <span className="font-semibold">{stayWarning}</span> Every night
                is priced like the arrival night.
              </p>
            </div>
          ) : null}
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── The answer ──────────────────────────────────────────── */}
      <div className="min-w-0 space-y-4">
        {!result && !running && !aboveNote && !error ? (
          <div className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
            Enter the group&apos;s request — the answer appears here.
          </div>
        ) : null}

        {running && !result && !aboveNote ? (
          <>
            <Skeleton className="h-56 w-full rounded-xl" />
            <ChartSkeleton height={220} />
          </>
        ) : null}

        {aboveNote ? (
          <Card>
            <CardContent>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Badge variant="success" className="h-7 px-3 text-[13px]">
                  Accept this group
                </Badge>
                <p className="text-[15px] font-medium text-foreground">
                  {formatEuro(aboveNote.rate, { decimals: 2 })} is{" "}
                  {Math.abs(aboveNote.rate - aboveNote.pH) < 0.005
                    ? "equal to"
                    : "above"}{" "}
                  the {aboveNote.monthName} individual-guest rate (
                  {formatEuro(aboveNote.pH, { decimals: 2 })}).
                </p>
              </div>
              <p className="mt-2 text-[13px] text-muted-foreground">
                The group pays no less than an individual guest would, so it
                can never earn less than the rooms it takes. Enter a lower
                rate to see where the minimum is.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {result ? <ResultWarnings warnings={result.warnings} /> : null}

        {result && verdict && groupRevenue != null && displacedRevenue != null ? (
          <div className={cn("space-y-4 transition-opacity duration-300", running && "opacity-50")}>
            <Card>
              <CardContent>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Badge
                    variant={result.accept ? "success" : "destructive"}
                    className="h-7 px-3 text-[13px]"
                  >
                    {result.accept ? "Accept this group" : "Reject at this rate"}
                  </Badge>
                  <p className="text-[15px] font-medium text-foreground">
                    {result.accept
                      ? "Taking the group earns more than keeping the rooms."
                      : "Keeping the rooms earns more than this group."}
                  </p>
                </div>

                <RateScale
                  offered={rateValid ? rate : result.p_L}
                  minimum={verdict.minimum}
                  individual={result.p_H}
                  onChange={(n) => setRateInput(String(n))}
                />

                <div className="mt-1 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setRateInput(String(Math.ceil(verdict.ask)))}
                    className="group rounded-lg border border-primary/20 bg-primary/[0.06] p-3 text-left transition-all hover:border-primary/50 hover:shadow-card active:scale-[0.99]"
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      Lowest rate worth accepting
                    </p>
                    <p className="mt-1 text-[26px] font-semibold tabular-nums text-primary-ink">
                      {formatEuro(result.breakeven_rate, { decimals: 2 })}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      per room per night, for {formatNumber(result.rooms)} rooms
                      on {formatDate(result.arrival_date)}
                    </p>
                    <p className="mt-1.5 text-[11px] font-medium text-primary-ink opacity-0 transition-opacity group-hover:opacity-100">
                      Click to try this rate
                    </p>
                  </button>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      Offered
                    </p>
                    <p className="mt-1 text-[26px] font-semibold tabular-nums text-foreground">
                      {formatEuro(result.p_L, { decimals: 2 })}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {gap < 0.005
                        ? "at the minimum"
                        : `${formatEuro(gap, { decimals: 2 })} ${
                            result.accept ? "above" : "below"
                          } the minimum (${formatEuro(
                            Math.abs(result.delta_revenue),
                          )} over ${formatNumber(result.nights)} ${
                            result.nights === 1 ? "night" : "nights"
                          })`}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Why</CardTitle>
                {tightness != null ? (
                  <CardDescription>
                    That night we expect {formatNumber(result.mu, 0)} of{" "}
                    {formatNumber(result.capacity)} rooms to be taken by other
                    guests ({formatNumber(tightness * 100, 0)}% full).
                  </CardDescription>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-3">
                <StatGrid cols={3}>
                  <StatCard
                    label="If we take the group"
                    value={formatEuro(groupRevenue)}
                    sub={`${formatNumber(result.rooms)} rooms × ${formatNumber(
                      result.nights,
                    )} nights × ${formatEuro(result.p_L, { decimals: 0 })}`}
                  />
                  <StatCard
                    label="If we refuse"
                    value={formatEuro(displacedRevenue)}
                    sub="what other guests would pay for those rooms"
                  />
                  <StatCard
                    label="Taking the group is"
                    value={formatEuro(result.delta_revenue, { signed: true })}
                    sub={result.accept ? "better" : "worse"}
                    tone={result.accept ? "positive" : "negative"}
                  />
                </StatGrid>
                <p className="text-[11px] text-muted-foreground">
                  Assumes the group stays every night it books.
                </p>
              </CardContent>
            </Card>

            {/* Policy: minimum rate by group size */}
            {curve ? (
              <Card>
                <CardHeader>
                  <CardTitle>
                    Minimum rate by group size
                    <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                      {formatDate(result.arrival_date)}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    Below the amber line, a block of that size is worth taking
                    at the offered rate.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <M2BreakevenCurve
                    points={curve.points}
                    offeredRate={result.p_L}
                    rooms={result.rooms}
                    breakeven={result.breakeven_rate}
                  />
                </CardContent>
              </Card>
            ) : null}
            <details className="rounded-xl border bg-card px-4 py-3">
              <summary className="cursor-pointer select-none text-[13px] font-medium text-foreground">
                Show the demand behind this answer
              </summary>
              <div className="mt-3">
                <M2DistributionChart
                  result={result}
                  displacedRevenue={displacedRevenue}
                />
              </div>
            </details>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The offer against the minimum — drag the "Offered" tag (or use the arrow
    keys) to try another rate; left of the dark tick loses money, right earns. */
export function RateScale({
  offered,
  minimum,
  individual,
  onChange,
}: {
  offered: number;
  minimum: number;
  individual: number;
  onChange: (rate: number) => void;
}) {
  const top = Math.ceil((Math.max(individual, minimum) * 1.3) / 10) * 10;
  const pct = (v: number) => Math.min(100, Math.max(0, (v / top) * 100));
  const accept = offered >= minimum;
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const fromPointer = (clientX: number) => {
    const el = track.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const v = ((clientX - box.left) / box.width) * top;
    onChange(Math.min(top, Math.max(1, Math.round(v))));
  };
  return (
    <div className="px-3 pb-3 pt-14 select-none">
      <div
        ref={track}
        className="relative h-3.5 cursor-pointer rounded-full"
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-l-full bg-down/25 transition-[width] duration-500"
          style={{ width: `${pct(minimum)}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 rounded-r-full bg-up/25"
          style={{ left: `${pct(minimum)}%` }}
        />
        <div
          className="absolute -bottom-1 -top-1 w-0.5 bg-foreground/70"
          style={{ left: `${pct(minimum)}%` }}
        />
        <div
          className="absolute -bottom-1 -top-1 w-0.5 bg-foreground/25"
          style={{ left: `${pct(individual)}%` }}
        />
        <span
          className="pointer-events-none absolute top-full mt-3 -translate-x-1/2 whitespace-nowrap text-xs text-muted-foreground"
          style={{ left: `${pct(minimum)}%` }}
        >
          Minimum{" "}
          <b className="font-semibold tabular-nums text-foreground">
            {formatEuro(minimum, { decimals: 2 })}
          </b>
        </span>
        <span
          className="pointer-events-none absolute top-full mt-3 -translate-x-1/2 whitespace-nowrap text-xs text-muted-foreground"
          style={{ left: `${Math.max(pct(individual), pct(minimum) + 22)}%` }}
        >
          Individual{" "}
          <b className="font-semibold tabular-nums text-foreground">
            {formatEuro(individual, { decimals: 0 })}
          </b>
        </span>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Offered rate"
          aria-valuemin={1}
          aria-valuemax={top}
          aria-valuenow={Math.round(offered)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowUp") {
              e.preventDefault();
              onChange(Math.min(top, Math.round(offered) + (e.shiftKey ? 10 : 1)));
            } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
              e.preventDefault();
              onChange(Math.max(1, Math.round(offered) - (e.shiftKey ? 10 : 1)));
            }
          }}
          className="absolute bottom-full mb-2 -translate-x-1/2 cursor-grab outline-none transition-[left] duration-150 active:cursor-grabbing"
          style={{ left: `${pct(offered)}%` }}
        >
          <span
            className={cn(
              "block whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold tabular-nums text-white shadow-pop transition-colors duration-300",
              accept ? "bg-up" : "bg-down",
            )}
          >
            Offered {formatEuro(offered, { decimals: 0 })}
          </span>
          <span
            className={cn(
              "mx-auto -mt-1.5 block size-3 rotate-45 rounded-[2px] transition-colors duration-300",
              accept ? "bg-up" : "bg-down",
            )}
          />
        </div>
      </div>
      <p className="mt-12 text-center text-[11px] text-muted-foreground">
        Drag the tag to try another rate
      </p>
    </div>
  );
}
