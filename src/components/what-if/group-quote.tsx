"use client";

import { useCallback, useState } from "react";
import { Calculator, CalendarClock, FileText, Info } from "lucide-react";
import { fetchM2Curve, fetchM2Defaults, runM2 } from "@/lib/api";
import type { Hotel, M2Curve, M2Params, M2Result } from "@/lib/types";
import { formatDate, formatEuro, formatNumber } from "@/lib/format";
import { stayRange } from "@/lib/stay";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { AdornedInput } from "@/components/adorned-input";
import { Stepper } from "@/components/what-if/fields";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { M2BreakevenCurve } from "@/components/charts/m2-breakeven-curve";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
import { FIRST_PLAN_DAY } from "@/lib/today";

/** Today in the app: the last night in the hotel's records. */
const FIRST_ARRIVAL = FIRST_PLAN_DAY;
const DEFAULT_ARRIVAL = "2017-10-09";

const cap = "text-xs font-medium uppercase tracking-wide text-muted-foreground";
const tile =
  "flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card";

function weekday(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function optionalNumber(text: string): number | undefined {
  if (text.trim() === "") return undefined;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/**
 * Group quote: a group asks for rooms; the screen gives the numbers to
 * negotiate with -- the lowest rate worth quoting, the biggest discount from
 * the regular rate and, at the rate the group asks for, the most rooms worth
 * giving. It runs only when asked (button), never while typing.
 */
export function GroupQuote({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();
  const [arrival, setArrival] = useState(DEFAULT_ARRIVAL);
  const [nights, setNights] = useState(4);
  const [rooms, setRooms] = useState(15);
  const [askingInput, setAskingInput] = useState("60");
  const [extraInput, setExtraInput] = useState("");
  const [costInput, setCostInput] = useState("");

  const [result, setResult] = useState<M2Result | null>(null);
  const [curve, setCurve] = useState<M2Curve | null>(null);
  const [answeredKey, setAnsweredKey] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const capacity = hotels.find((h) => h.code === hotel)?.capacity ?? 187;
  const roomCount = Math.min(capacity - 1, Math.max(1, rooms));
  const asking = optionalNumber(askingInput);
  const extra = optionalNumber(extraInput);
  const cost = optionalNumber(costInput);

  const defaults = useAnalytic(
    hotel,
    hydrated,
    useCallback((h: string) => fetchM2Defaults(h, FIRST_ARRIVAL), []),
  );
  const maxArrival = defaults.data?.max_arrival_date ?? "2017-12-29";
  const arrivalOk = arrival >= FIRST_ARRIVAL && arrival <= maxArrival;

  const params: M2Params = {
    hotel,
    arrival_date: arrival,
    nights,
    rooms: roomCount,
    ...(asking != null && asking >= 1 ? { rate: asking } : {}),
    ...(extra ? { extra_spend: extra } : {}),
    ...(cost ? { service_cost: cost } : {}),
  };
  const key = JSON.stringify(params);
  const stale = result != null && answeredKey !== key;

  async function work() {
    setError(null);
    setRunning(true);
    try {
      const [res, c] = await Promise.all([
        runM2(params),
        fetchM2Curve(hotel, arrival, undefined, nights).catch(() => null),
      ]);
      setResult(res);
      setCurve(c);
      setAnsweredKey(key);
    } catch (e) {
      setResult(null);
      setCurve(null);
      setError(e instanceof Error ? e.message : "The quote could not be worked out.");
    } finally {
      setRunning(false);
    }
  }

  const stay = stayRange(arrival, nights);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr_1.2fr]">
            <div className={tile}>
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="gq-arrival" className={cap}>
                    Arrival date
                  </Label>
                  <Input
                    id="gq-arrival"
                    type="date"
                    value={arrival}
                    min={FIRST_ARRIVAL}
                    max={maxArrival}
                    onChange={(e) => setArrival(e.target.value)}
                    aria-invalid={!arrivalOk}
                    className="h-10 bg-background font-medium"
                  />
                </div>
                <Stepper stacked id="gq-nights" label="Nights" unit="nights" value={nights} min={1} max={30} onChange={setNights} />
              </div>
              {!arrivalOk ? (
                <p className="text-xs font-medium text-warn-ink">
                  Pick a date between {formatDate(FIRST_ARRIVAL)} and {formatDate(maxArrival)}.
                </p>
              ) : stay ? (
                <p className="mt-auto flex items-baseline justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-[13px] tabular-nums">
                  <span className="text-muted-foreground">Stay</span>
                  <b className="font-semibold text-foreground">{stay}</b>
                </p>
              ) : null}
            </div>

            <div className={tile}>
              <Stepper stacked id="gq-rooms" label="Rooms asked for" unit="rooms" value={rooms} min={1} max={capacity - 1} onChange={setRooms} />
              <p className="mt-auto flex items-baseline justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-[13px] tabular-nums">
                <span className="text-muted-foreground">
                  {roomCount} × {nights}
                </span>
                <b className="whitespace-nowrap font-semibold text-foreground">
                  {formatNumber(roomCount * nights)}&nbsp;room‑nights
                </b>
              </p>
            </div>

            <div className={tile}>
              <Label htmlFor="gq-asking" className={cap}>
                Rate the group asks for <span className="normal-case tracking-normal">(optional)</span>
              </Label>
              <AdornedInput
                id="gq-asking"
                adornment="€"
                type="number"
                min={1}
                max={1000}
                step={1}
                inputMode="decimal"
                placeholder="per room per night"
                value={askingInput}
                onChange={(e) => setAskingInput(e.target.value)}
                className="[&_input]:h-10 [&_input]:bg-background [&_input]:text-base [&_input]:font-semibold"
              />
              <p className="mt-auto text-[12px] text-muted-foreground">
                Leave empty to get only the lowest rate to quote.
              </p>
            </div>
          </div>

          <details className="rounded-lg border bg-muted/30">
            <summary className="cursor-pointer select-none px-3 py-2.5 text-xs font-semibold text-foreground">
              More about the group (optional)
            </summary>
            <div className="grid gap-4 border-t px-3 py-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="gq-extra">Extra spend per room per night</Label>
                <AdornedInput id="gq-extra" adornment="€" type="number" min={0} step={1} inputMode="decimal" placeholder="0" value={extraInput} onChange={(e) => setExtraInput(e.target.value)} />
                <p className="text-[12px] text-muted-foreground">Food, drinks, meeting rooms. Lowers the rate by the same amount.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gq-cost">Cost of servicing a room per night</Label>
                <AdornedInput id="gq-cost" adornment="€" type="number" min={0} step={1} inputMode="decimal" placeholder="0" value={costInput} onChange={(e) => setCostInput(e.target.value)} />
                <p className="text-[12px] text-muted-foreground">Cleaning, laundry, amenities. Raises the rate by the same amount.</p>
              </div>
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={work} disabled={running || !hydrated || !arrivalOk} className="gap-2">
              <Calculator className="size-4" aria-hidden="true" />
              {running ? "Working out…" : "Work out the quote"}
            </Button>
            {stale ? (
              <span className="text-[13px] text-muted-foreground">
                The request changed. Press the button to update the answer.
              </span>
            ) : null}
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {!result && !running && !error ? (
        <div className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
          Enter the group&apos;s request and press <b className="text-foreground">Work out the quote</b>.
        </div>
      ) : null}
      {running && !result ? <Skeleton className="h-56 w-full rounded-xl" /> : null}

      {result ? (
        <div className={cn("space-y-4 transition-opacity duration-300", (stale || running) && "opacity-60")}>
          <ResultWarnings warnings={result.warnings} />
          <QuoteAnswer result={result} />
          <QuoteNotes result={result} />
          {curve && curve.points.length > 1 ? (
            <Card>
              <CardHeader>
                <CardTitle>Lowest rate by group size</CardTitle>
                <CardDescription>
                  Same dates and nights. Bigger groups push out more individual guests, so they need a higher rate.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <M2BreakevenCurve
                  points={curve.points}
                  offeredRate={result.p_L ?? result.floor_rate}
                  offeredLabel={result.p_L != null ? "Asking" : "Quote"}
                  rooms={result.rooms}
                  breakeven={result.floor_rate}
                />
              </CardContent>
            </Card>
          ) : null}
          <ForAnalysts result={result} />
        </div>
      ) : null}
    </div>
  );
}

function QuoteAnswer({ result }: { result: M2Result }) {
  const fit = result.max_rooms_at_rate;
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-primary/25 bg-primary/[0.06] p-4">
            <p className={cap}>Lowest rate to quote</p>
            <p className="mt-1 text-[30px] font-semibold tabular-nums text-primary-ink">
              {formatEuro(result.floor_rate, { decimals: 2 })}
            </p>
            <p className="text-[12px] text-muted-foreground">
              per room per night, {formatNumber(result.rooms)} rooms × {formatNumber(result.nights)}{" "}
              {result.nights === 1 ? "night" : "nights"} from {formatDate(result.arrival_date)}
            </p>
          </div>
          {result.quiet_stay ? (
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className={cap}>Individual guests usually pay</p>
              <p className="mt-1 text-[30px] font-semibold tabular-nums text-foreground">
                {formatEuro(result.reference_rate, { decimals: 2 })}
              </p>
              <p className="text-[12px] text-muted-foreground">
                in these nights. The rooms would otherwise stay empty, so start the talk from here.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className={cap}>Biggest discount</p>
              <p className="mt-1 text-[30px] font-semibold tabular-nums text-foreground">
                {result.max_discount_pct != null ? `${formatNumber(Math.max(0, result.max_discount_pct), 0)}%` : "–"}
              </p>
              <p className="text-[12px] text-muted-foreground">
                below the {formatEuro(result.reference_rate, { decimals: 2 })} individual guests usually pay in these nights
              </p>
            </div>
          )}
        </div>

        {result.p_L != null && fit != null ? (
          <div
            className={cn(
              "rounded-xl border px-4 py-3",
              result.all_rooms_fit
                ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100"
                : "border-amber-300 bg-amber-50 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100",
            )}
          >
            <p className="text-[15px] font-semibold">
              {result.all_rooms_fit
                ? `At ${formatEuro(result.p_L, { decimals: 2 })}, all ${formatNumber(result.rooms)} rooms are worth giving.`
                : fit === 0
                  ? `At ${formatEuro(result.p_L, { decimals: 2 })}, no rooms are worth giving.`
                  : `At ${formatEuro(result.p_L, { decimals: 2 })}, give at most ${formatNumber(fit)} of the ${formatNumber(result.rooms)} rooms.`}
            </p>
            {!result.all_rooms_fit ? (
              <p className="mt-0.5 text-[13px] opacity-80">
                For all {formatNumber(result.rooms)} rooms, ask for at least {formatEuro(Math.ceil(result.floor_rate), { decimals: 0 })}.
              </p>
            ) : null}
          </div>
        ) : null}

        {result.quiet_stay ? (
          <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-[13px]">
            <Info className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
            <p>
              <b>These nights still have plenty of empty rooms.</b> Taking the group does not turn away
              individual guests, so any rate above your cost of servicing the rooms adds to revenue.
            </p>
          </div>
        ) : result.decisive_night && result.nights > 1 ? (
          <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-[13px]">
            <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
            <p>
              <b>Busiest night: {weekday(result.decisive_night)}.</b> It sets the rate. Leaving it out or
              moving the dates gives a lower quote.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function QuoteNotes({ result }: { result: M2Result }) {
  const used = result.pickup_share;
  const notIncluded = [
    !result.extra_spend ? "What the group spends beyond the room (food, meeting rooms)" : null,
    !result.service_cost ? "Your cost of servicing each room" : null,
    "The terms of the contract (release date, penalties)",
  ].filter(Boolean) as string[];
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-xl border bg-card p-4 text-[13px] leading-relaxed">
        <p className="mb-1.5 flex items-center gap-2 font-semibold text-foreground">
          <FileText className="size-4 text-primary-ink" aria-hidden="true" />
          Before you send the quote
        </p>
        {result.pickup_basis && used < 1 ? (
          <p>
            Groups that book this far ahead often use fewer rooms than they ask for: at this hotel,
            about {formatNumber(used * 10, 0)} of every 10 rooms booked {formatNumber(result.pickup_basis.days_ahead)} days
            ahead were used. This rate already allows for that.
          </p>
        ) : null}
        <p className="mt-1">
          Put a release date and a penalty for unused rooms in the contract. Rooms the group gives
          back before the release date can be sold to individual guests.
        </p>
      </div>
      <div className="rounded-xl border bg-muted/30 p-4 text-[13px] leading-relaxed">
        <p className="mb-1.5 font-semibold text-foreground">Not included in this rate</p>
        <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
          {notIncluded.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ForAnalysts({ result }: { result: M2Result }) {
  return (
    <details className="rounded-xl border bg-card px-4 py-3">
      <summary className="cursor-pointer select-none text-[13px] font-medium text-foreground">
        For analysts: night by night
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-[13px] tabular-nums">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Night</th>
              <th className="py-1.5 pr-3 text-right font-medium">Individual rooms expected</th>
              <th className="py-1.5 pr-3 text-right font-medium">Individual rate</th>
              <th className="py-1.5 pr-3 text-right font-medium">Individual rooms lost</th>
              <th className="py-1.5 text-right font-medium">Lowest rate that night</th>
            </tr>
          </thead>
          <tbody>
            {result.nights_detail.map((n) => (
              <tr key={n.date} className="border-t">
                <td className="py-1.5 pr-3">{weekday(n.date)}</td>
                <td className="py-1.5 pr-3 text-right">{formatNumber(n.forecast_rooms, 1)} of {formatNumber(result.capacity)}</td>
                <td className="py-1.5 pr-3 text-right">{formatEuro(n.individual_rate, { decimals: 2 })}</td>
                <td className="py-1.5 pr-3 text-right">{formatNumber(n.rooms_lost, 1)}</td>
                <td className="py-1.5 text-right font-medium">{formatEuro(n.floor, { decimals: 2 })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[12px] text-muted-foreground">
          Rooms the group is expected to use: {formatNumber(result.expected_rooms_used, 1)} of{" "}
          {formatNumber(result.rooms)} ({formatNumber(result.pickup_share * 100, 0)}%). Forecast method:{" "}
          {result.forecast_method === "snaive7" ? "same night last week" : "Holt–Winters"}; demand spread
          ±{formatNumber(result.sigma, 1)} rooms. The quote is the average of the nightly rates.
        </p>
      </div>
    </details>
  );
}
