"use client";

import { TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Stepper } from "@/components/what-if/fields";
import { RateScale } from "@/components/what-if/m2-group-decision";
import { AdornedInput } from "@/components/adorned-input";
import { cn } from "cn";
import {
  fetchM2Defaults,
  runM2,
  runM4,
} from "@/lib/api";
import type {
  Hotel,
  M2Result,
  M4Result,
} from "@/lib/types";
import {
  formatDateShort,
  formatEuro,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { groupVerdict } from "@/lib/group-verdict";
import { lastNight, stayRange } from "@/lib/stay";
import { ErrorNote } from "@/components/error-note";
import { StatCard, StatGrid } from "@/components/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";

/**
 * The operations desk applies the models with their default assumptions.
 * Each card is written as the sentence the person at the desk needs:
 * take it / quote this number / stop at this limit.
 */
export function OperationsDesk({ hotels }: { hotels: Hotel[] }) {
  const { hotel } = useSelectedHotel();

  return (
    <Tabs defaultValue="group">
      <TabsList className="max-w-full overflow-x-auto">
        <TabsTrigger value="group">Group offer</TabsTrigger>
        <TabsTrigger value="arrival">Arrival night</TabsTrigger>
      </TabsList>
      <TabsContent value="group" className="mt-4">
        <GroupOfferCard hotel={hotel} hotels={hotels} />
      </TabsContent>
      <TabsContent value="arrival" className="mt-4">
        <ArrivalNightCard hotel={hotel} />
      </TabsContent>
    </Tabs>
  );
}

/** The decision, set apart: a small label, then the one line to act on. */
function YourAnswer({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/[0.06] px-5 py-4">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary-ink">
        Your answer
      </p>
      <p className="mt-1 text-xl font-semibold leading-snug text-foreground">
        {children}
      </p>
    </div>
  );
}

/* ── 1. a group offer at the desk ───────────────────────────── */

/**
 * A group phones in. Four facts from the call, one of three answers, and the
 * sentence to say. The minimum rate is the group model's breakeven, set by the
 * revenue manager's model; the desk only applies it.
 */
function GroupOfferCard({ hotel, hotels }: { hotel: string; hotels: Hotel[] }) {
  const [arrival, setArrival] = useState("2017-08-31");
  const [nights, setNights] = useState(3);
  const [rooms, setRooms] = useState(25);
  const [rate, setRate] = useState(100);
  const [pHInput, setPHInput] = useState("");
  const [result, setResult] = useState<M2Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [shownAbove, setShownAbove] = useState(false);

  const capacity = hotels.find((h) => h.code === hotel)?.capacity ?? 187;
  const roomCount = Math.min(capacity, Math.max(1, rooms));

  // The individual-guest rate for the arrival month, to catch an offer that
  // is already at or above it (the model only prices discounts).
  const defaults = useAnalytic(
    hotel,
    hotel !== "",
    useCallback((h: string) => fetchM2Defaults(h, arrival), [arrival]),
  );
  const pHOverride = Number(pHInput) > 0 ? Number(pHInput) : null;
  const pH = pHOverride ?? defaults.data?.p_H ?? null;
  const aboveIndividual = pH != null && rate >= pH;

  // The model prices every night like the arrival night, so say when the stay
  // leaves the arrival month or runs past the last night in the data.
  const stay = stayRange(arrival, nights);
  const end = lastNight(arrival, nights);
  const beyondData = end != null && end > "2017-08-31";
  const crossesMonth = end != null && end.slice(0, 7) !== arrival.slice(0, 7);
  const stayWarning = beyondData
    ? "This stay runs past the data, which ends on 31 Aug 2017."
    : crossesMonth
      ? "This stay crosses into another month."
      : null;

  // An answer belongs to the call it was asked for; while it is being
  // refreshed the old one stays on screen, dimmed.
  const callKey = `${hotel}|${arrival}|${nights}|${roomCount}|${rate}|${pHOverride ?? ""}`;
  const [answeredKey, setAnsweredKey] = useState("");
  const stale = loading || answeredKey !== callKey;
  const requestId = useRef(0);

  async function check() {
    setError(null);
    const mine = ++requestId.current;
    if (aboveIndividual) {
      setResult(null);
      setShownAbove(true);
      setAnsweredKey(callKey);
      return;
    }
    setShownAbove(false);
    setLoading(true);
    try {
      const data = await runM2({
        hotel,
        arrival_date: arrival,
        nights,
        rooms: roomCount,
        rate,
        ...(pHOverride != null ? { p_H: pHOverride } : {}),
      });
      if (mine !== requestId.current) return;
      setResult(data);
      setAnsweredKey(callKey);
    } catch (e) {
      if (mine !== requestId.current) return;
      setResult(null);
      setError(e instanceof Error ? e.message : "The model call failed.");
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }

  // The answer follows the call (short delay while typing or dragging).
  useEffect(() => {
    if (hotel === "" || rate <= 0 || defaults.loading) return;
    const timer = setTimeout(check, 600);
    return () => clearTimeout(timer);
    // check only reads the values in callKey and the individual rate
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callKey, defaults.loading, defaults.data]);

  const verdict = result
    ? groupVerdict(result.p_L, result.breakeven_rate, result.p_H)
    : null;
  const tone = {
    take: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200",
    decline: "border-red-300 bg-red-50 text-red-900 dark:bg-red-500/10 dark:text-red-200",
  };
  const cap = "text-xs font-medium uppercase tracking-wide text-muted-foreground";
  const tile = "flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card";

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[1.55fr_1fr_1.1fr]">
            <div className={tile}>
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="ops-arrival" className={cap}>
                    Arrival
                  </Label>
                  <Input
                    id="ops-arrival"
                    type="date"
                    min="2015-10-01"
                    max={defaults.data?.max_arrival_date ?? "2017-08-31"}
                    value={arrival}
                    onChange={(e) => setArrival(e.target.value)}
                    className="h-10 bg-background font-medium"
                  />
                </div>
                <Stepper
                  stacked
                  id="ops-nights"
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

            <div className={tile}>
              <Stepper
                stacked
                id="ops-rooms"
                label="Rooms"
                unit="rooms"
                value={rooms}
                min={1}
                max={capacity}
                invalid={rooms !== roomCount}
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
              {rooms !== roomCount ? (
                <p className="text-xs font-medium text-amber-800">
                  {hotel} has {capacity} rooms — checking {roomCount}.
                </p>
              ) : null}
            </div>

            <div className={tile}>
              <Label htmlFor="ops-rate" className={cap}>
                Offered rate per room per night
              </Label>
              <AdornedInput
                id="ops-rate"
                adornment="€"
                type="number"
                min={1}
                step={1}
                value={rate}
                onChange={(e) => setRate(Number(e.target.value) || 0)}
                className="[&_input]:h-10 [&_input]:bg-background [&_input]:text-base [&_input]:font-semibold"
              />
              {defaults.data ? (
                <button
                  type="button"
                  onClick={() => setRate(Math.round(defaults.data!.p_H))}
                  className="group/ind mt-auto flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-left text-[13px] text-foreground transition-all hover:border-primary/50 hover:shadow-card active:scale-[0.98]"
                >
                  <span>
                    Individual{" "}
                    <b className="font-semibold tabular-nums">
                      {formatEuro(defaults.data.p_H, { decimals: 0 })}
                    </b>{" "}
                    <span className="text-muted-foreground">
                      in {defaults.data.month_name}
                    </span>
                  </span>
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary-ink transition-colors group-hover/ind:bg-primary group-hover/ind:text-primary-foreground">
                    Use
                  </span>
                </button>
              ) : null}
            </div>
          </div>

          <details className="w-fit min-w-[220px] rounded-lg border bg-muted/30">
            <summary className="cursor-pointer select-none px-3 py-2.5 text-xs font-semibold text-foreground">
              Advanced
            </summary>
            <div className="space-y-1.5 border-t px-3 py-3">
              <Label htmlFor="ops-ph" className="text-xs">
                Individual-guest rate (optional)
              </Label>
              <Input
                id="ops-ph"
                type="number"
                min={1}
                step={0.01}
                placeholder={
                  defaults.data
                    ? `${defaults.data.p_H.toFixed(2)} (${defaults.data.month_name} average)`
                    : ""
                }
                value={pHInput}
                onChange={(e) => setPHInput(e.target.value)}
                className="h-9"
              />
              <p className="text-[12px] text-muted-foreground">
                Fill in only if the revenue manager gave you a different rate.
              </p>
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

      <Card className={cn("transition-opacity duration-300", stale && (result || shownAbove) && "opacity-60")}>
        <CardContent>
          {shownAbove && pH != null ? (
            <div className="space-y-4">
              <div className={`rounded-xl border px-5 py-4 ${tone.take}`}>
                <p className="text-2xl font-semibold">Take the block</p>
                <p className="mt-1 text-[14px] text-foreground/80">
                  {formatEuro(rate, { decimals: 2 })} is{" "}
                  {Math.abs(rate - pH) < 0.005 ? "equal to" : "above"} the
                  individual-guest rate ({formatEuro(pH, { decimals: 2 })}).
                </p>
              </div>
              <YourAnswer>Accept it.</YourAnswer>
            </div>
          ) : result && verdict ? (
            <div className="space-y-4">
              <div className={`rounded-xl border px-5 py-4 ${tone[verdict.kind]}`}>
                <p className="text-2xl font-semibold">
                  {verdict.kind === "take" ? "Take the block" : "Decline at this rate"}
                </p>
                <p className="mt-1 text-[14px] text-foreground/80">
                  {formatEuro(result.p_L, { decimals: 2 })}{" "}
                  {verdict.kind === "take" ? "clears" : "is below"} the minimum of{" "}
                  {formatEuro(verdict.minimum, { decimals: 2 })}.
                </p>
              </div>

              <RateScale
                offered={rate > 0 ? rate : result.p_L}
                minimum={verdict.minimum}
                individual={result.p_H}
                onChange={(n) => setRate(n)}
              />

              <YourAnswer>
                {verdict.kind === "take"
                  ? "Accept it."
                  : `“For ${result.rooms} rooms we can offer ${formatEuro(verdict.ask, { decimals: 2 })} per room per night.”`}
              </YourAnswer>
              <StatGrid cols={2}>
                <StatCard
                  label="Lowest worth accepting"
                  value={formatEuro(verdict.minimum, { decimals: 2 })}
                  sub="per room per night"
                  dominant
                />
                <StatCard
                  label="They offered"
                  value={formatEuro(result.p_L, { decimals: 2 })}
                  sub={`individual guests pay ${formatEuro(result.p_H, { decimals: 2 })}${pHOverride != null ? " (your entry)" : ""}`}
                />
              </StatGrid>
              <div className="rounded-lg bg-muted/40 px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">
                    Lowest worth accepting
                  </span>{" "}
                  is the rate at which the group earns the same as those rooms
                  would from other guests.
                </p>
                <p>Assumes the group stays every night it books.</p>
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Enter the call — the answer appears here.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ── 2. the arrival night: limit and walks ──────────────────── */

function addIsoDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function ArrivalNightCard({ hotel }: { hotel: string }) {
  /* "Today" is the last day of the data, as in the group card. The month and
     the days ahead both follow from the arrival date, so the clerk enters one
     thing instead of two numbers. */
  const today = "2017-08-31";
  const [arrival, setArrival] = useState(addIsoDays(today, 7));
  const cutoff = Math.round(
    (Date.parse(`${arrival}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
  const month = Number(arrival.slice(5, 7));
  const validArrival = arrival.length === 10 && cutoff >= 1 && cutoff <= 30;
  const [result, setResult] = useState<M4Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const callKey = `${hotel}|${month}|${cutoff}`;
  const [answeredKey, setAnsweredKey] = useState("");
  const stale = loading || answeredKey !== callKey;
  const requestId = useRef(0);

  async function check() {
    setLoading(true);
    setError(null);
    const mine = ++requestId.current;
    try {
      const data = await runM4({ hotel, month, cutoff });
      if (mine !== requestId.current) return;
      setResult(data);
      setAnsweredKey(callKey);
    } catch (e) {
      if (mine !== requestId.current) return;
      setResult(null);
      setError(e instanceof Error ? e.message : "The model call failed.");
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (hotel === "" || !validArrival) return;
    const timer = setTimeout(check, 400);
    return () => clearTimeout(timer);
    // check only reads the values in callKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callKey, validArrival]);

  const walks = result ? Number(result.expected_walks) : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(240px,320px)_1fr]">
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <Label htmlFor="ops-night" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Arrival night
              </Label>
              <Input
                id="ops-night"
                type="date"
                min={addIsoDays(today, 1)}
                max={addIsoDays(today, 30)}
                value={arrival}
                onChange={(e) => setArrival(e.target.value)}
                className="h-10 bg-background font-medium"
              />
            </div>
            <div className="flex items-center">
              <p className="rounded-md border bg-background px-3 py-2 text-[13px] text-foreground">
                {validArrival ? (
                  <>
                    Today is <b className="font-semibold">{formatDateShort(today)}</b>, so{" "}
                    <b className="font-semibold tabular-nums">{cutoff}</b>{" "}
                    {cutoff === 1 ? "day" : "days"} ahead.
                  </>
                ) : (
                  "Pick a night within 30 days of today."
                )}
              </p>
            </div>
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      <Card className={cn("transition-opacity duration-300", stale && result && "opacity-60")}>
        <CardContent>
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl border bg-muted/40 px-5 py-4">
                <p className="text-[13px] text-muted-foreground">
                  Stop taking bookings at
                </p>
                <p className="mt-0.5 text-[56px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                  {formatNumber(result.B_star)}
                </p>
                <p className="mt-2 text-[14px] text-foreground/80">
                  {formatNumber(result.overbooking_level)} more than the{" "}
                  {formatNumber(result.capacity)} rooms.
                </p>
              </div>
              <YourAnswer>
                Sell up to {formatNumber(result.B_star)}, then stop.
              </YourAnswer>
              <StatGrid cols={3}>
                <StatCard
                  label="Chance of a walk"
                  value={formatPercent(result.p_walk_at_least_one * 100, 1)}
                  sub="at least one guest"
                />
                <StatCard
                  label="Walks expected"
                  value={formatNumber(walks, 2)}
                  sub={walks === 1 ? "guest per night" : "guests per night"}
                />
                <StatCard
                  label="Cost per walk"
                  value={formatEuro(result.walk_cost, { decimals: 2 })}
                  sub="compensation and goodwill"
                />
              </StatGrid>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Pick the arrival night — the answer appears here.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
