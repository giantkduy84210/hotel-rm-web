"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Calculator, FileText } from "lucide-react";
import { fetchM2Curve, fetchM2Defaults, runM2 } from "@/lib/api";
import { KeepRequest } from "@/components/decision/keep-request";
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
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
import { Answer, Facts, Field, TaskLayout, Tip, Waiting, type Tone } from "@/components/decision/kit";
import { FIRST_PLAN_DAY } from "@/lib/today";

/** Today in the app: the last night in the hotel's records. */
const FIRST_ARRIVAL = FIRST_PLAN_DAY;
/* a new request opens on the first night that can still be sold */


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
  const [arrival, setArrival] = useState(FIRST_ARRIVAL);
  const [nights, setNights] = useState(4);
  const [rooms, setRooms] = useState(10);
  const [askingInput, setAskingInput] = useState("");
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

  const inputs = (
    <>
      <Field label="Arrival date" htmlFor="gq-arrival" hint={!arrivalOk ? `Pick a date between ${formatDate(FIRST_ARRIVAL)} and ${formatDate(maxArrival)}.` : stay ?? undefined}>
        <Input
          id="gq-arrival"
          type="date"
          value={arrival}
          min={FIRST_ARRIVAL}
          max={maxArrival}
          onChange={(e) => setArrival(e.target.value)}
          aria-invalid={!arrivalOk}
          className="h-10 font-medium"
        />
      </Field>
      <div className="space-y-3">
        <Stepper id="gq-nights" label="Nights" unit="nights" value={nights} min={1} max={30} onChange={setNights} />
        <Stepper id="gq-rooms" label="Rooms asked for" unit="rooms" value={rooms} min={1} max={capacity - 1} onChange={setRooms} />
      </div>
      <Field label="Rate the group offers (optional)" htmlFor="gq-asking" hint="Per room per night. Leave empty to get only the lowest rate.">
        <AdornedInput
          id="gq-asking"
          adornment="€"
          type="number"
          min={1}
          max={1000}
          step={1}
          inputMode="decimal"
          placeholder="e.g. 60"
          value={askingInput}
          onChange={(e) => setAskingInput(e.target.value)}
          className="[&_input]:h-10 [&_input]:text-base [&_input]:font-semibold"
        />
      </Field>
      <details className="group rounded-xl border">
        <summary className="cursor-pointer select-none px-3 py-2.5 text-[13px] font-medium text-foreground">More about the group</summary>
        <div className="space-y-4 border-t px-3 py-3">
          <Field label="Extra spend per room per night" htmlFor="gq-extra" hint="Food, drinks, meeting rooms.">
            <AdornedInput id="gq-extra" adornment="€" type="number" min={0} step={1} inputMode="decimal" placeholder="0" value={extraInput} onChange={(e) => setExtraInput(e.target.value)} />
          </Field>
          <Field label="Cost of servicing a room per night" htmlFor="gq-cost" hint="Cleaning, laundry, amenities.">
            <AdornedInput id="gq-cost" adornment="€" type="number" min={0} step={1} inputMode="decimal" placeholder="0" value={costInput} onChange={(e) => setCostInput(e.target.value)} />
          </Field>
        </div>
      </details>
      <Button onClick={work} disabled={running || !hydrated || !arrivalOk} className="h-10 w-full gap-2">
        <Calculator className="size-4" aria-hidden="true" />
        {running ? "Working out…" : "Work out the quote"}
      </Button>
      {stale ? <p className="text-[12px] text-muted-foreground">The request changed. Press the button again.</p> : null}
      {error ? <ErrorNote message={error} /> : null}
    </>
  );

  return (
    <TaskLayout inputs={inputs}>
      {!result ? (
        running ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : (
          <Waiting>Enter the group&apos;s request and press <b className="mx-1 text-foreground">Work out the quote</b>.</Waiting>
        )
      ) : (
        <>
          <ResultWarnings warnings={result.warnings} />
          <QuoteAnswer result={result} dim={stale || running} />
          {!result.quiet_stay && curve && curve.points.length > 1 ? (
            <Card className={cn((stale || running) && "opacity-60")}>
              <CardHeader>
                <CardTitle>Lowest rate by group size</CardTitle>
                <CardDescription>Same dates. Bigger groups push out more individual guests, so they need a higher rate. If the group will not pay the rate, offer fewer rooms at the rate it offers.</CardDescription>
              </CardHeader>
              <CardContent>
                <M2BreakevenCurve
                  points={curve.points}
                  offeredRate={result.p_L ?? result.floor_rate}
                  offeredLabel={result.p_L != null ? "Offered" : "Quote"}
                  rooms={result.rooms}
                  breakeven={result.floor_rate}
                />
              </CardContent>
            </Card>
          ) : null}
          {!stale ? <KeepRequest hotel={hotel} result={result} /> : null}
          <QuoteNotes result={result} />
        </>
      )}
    </TaskLayout>
  );
}

function QuoteAnswer({ result, dim }: { result: M2Result; dim: boolean }) {
  const fit = result.max_rooms_at_rate;
  const stay = `${formatNumber(result.rooms)} rooms × ${formatNumber(result.nights)} ${result.nights === 1 ? "night" : "nights"}, ${stayRange(result.arrival_date, result.nights) ?? formatDate(result.arrival_date)}`;
  const offer =
    result.p_L != null && fit != null
      ? result.all_rooms_fit
        ? { tone: "good" as const, text: `At ${formatEuro(result.p_L, { decimals: 2 })}, all ${formatNumber(result.rooms)} rooms are worth giving.` }
        : fit === 0
          ? { tone: "bad" as const, text: `At ${formatEuro(result.p_L, { decimals: 2 })}, no rooms are worth giving.` }
          : { tone: "warn" as const, text: `At ${formatEuro(result.p_L, { decimals: 2 })}, give at most ${formatNumber(fit)} of the ${formatNumber(result.rooms)} rooms.` }
      : null;

  const rows: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: Tone }[] = [];
  if (offer) {
    rows.push({ label: `Group offers ${formatEuro(result.p_L!, { decimals: 2 })}`, hint: offer.text, value: result.all_rooms_fit ? "Take it" : fit === 0 ? "Too low" : `${formatNumber(fit!)} rooms`, tone: offer.tone });
    if (!result.all_rooms_fit) rows.push({ label: `For all ${formatNumber(result.rooms)} rooms, ask for at least`, value: formatEuro(Math.ceil(result.floor_rate), { decimals: 0 }) });
  }
  rows.push({ label: "Individual guests usually pay", hint: "these nights", value: formatEuro(result.reference_rate, { decimals: 2 }) });
  if (!result.quiet_stay && result.max_discount_pct != null) {
    const pct = Math.max(0, result.max_discount_pct);
    rows.push({
      label: "Discount before the hotel starts to lose money",
      hint:
        pct > 50 && !result.service_cost
          ? "A floor, not a target: few guests are pushed out, so nothing but your own costs limits it. Start the talk at the individual rate, and add your cost of servicing a room (More about the group) for a realistic floor."
          : "A floor, not a target: start the talk at the individual rate.",
      value: `${formatNumber(pct, 0)}%`,
    });
  }
  if (!result.quiet_stay && result.decisive_night && result.nights > 1) rows.push({ label: "Busiest night", hint: "it sets the rate; moving the dates gives a lower quote", value: weekday(result.decisive_night) });

  return (
    <>
      {result.quiet_stay ? (
        <Answer dim={dim} label="Start the talk at" value={formatEuro(result.reference_rate, { decimals: 2 })} unit="per room per night" status={{ tone: "good", text: "Plenty of empty rooms" }}>
          What individual guests pay these nights. The group turns nobody away, so any rate above
          {result.service_cost ? ` ${formatEuro(result.floor_rate, { decimals: 2 })}` : " your cost of servicing a room"} is worth taking. {stay}.
        </Answer>
      ) : (
        <Answer dim={dim} label="Lowest rate to quote" value={formatEuro(result.floor_rate, { decimals: 2 })} unit="per room per night" status={offer ? { tone: offer.tone, text: result.all_rooms_fit ? "Offer is fine" : fit === 0 ? "Offer too low" : "Offer covers part" } : undefined}>
          Below this, the group earns less than the individual guests it pushes out. {stay}.
        </Answer>
      )}
      <Facts dim={dim} rows={rows} />
    </>
  );
}

function QuoteNotes({ result }: { result: M2Result }) {
  const used = result.pickup_share;
  return (
    <Tip icon={<FileText className="size-4" aria-hidden="true" />}>
      <p className="font-medium text-foreground">Before you send the quote</p>
      {result.pickup_basis && used < 1 ? (
        <p>
          Groups booking this far ahead use about {formatNumber(used * 10, 0)} of every 10 rooms they ask for; the rate already allows for that.
        </p>
      ) : null}
      <p>Put a release date and a penalty for unused rooms in the contract.</p>
    </Tip>
  );
}
