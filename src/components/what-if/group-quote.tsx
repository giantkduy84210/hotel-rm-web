"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Calculator, FileText } from "lucide-react";
import { fetchM2Curve, fetchM2Defaults, runM2 } from "@/lib/api";
import { KeepRequest } from "@/components/decision/keep-request";
import type { Hotel, M2Curve, M2Params, M2Result } from "@/lib/types";
import { formatDate, formatEuro, formatNumber } from "@/lib/format";
import { stayRange } from "@/lib/stay";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { AdornedInput } from "@/components/adorned-input";
import { NextStep, type Next } from "@/components/next-step";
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
  const [nightsInput, setNightsInput] = useState("");
  const [roomsInput, setRoomsInput] = useState("");
  const [askingInput, setAskingInput] = useState("");
  const [extraInput, setExtraInput] = useState("");
  const [costInput, setCostInput] = useState("");

  const [result, setResult] = useState<M2Result | null>(null);
  const [curve, setCurve] = useState<M2Curve | null>(null);
  const [answeredKey, setAnsweredKey] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const capacity = hotels.find((h) => h.code === hotel)?.capacity ?? 187;
  const whole = (s: string, max: number) => (/^\d+$/.test(s.trim()) && Number(s) >= 1 && Number(s) <= max ? Number(s) : null);
  const nights = whole(nightsInput, 30);
  const roomCount = whole(roomsInput, capacity - 1);
  const asking = optionalNumber(askingInput);
  const extra = optionalNumber(extraInput);
  const cost = optionalNumber(costInput);

  /* a link from Groups this week may carry the group's request */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.get("arrival")) return;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of the link; the URL is not available during SSR */
    setArrival(q.get("arrival") ?? FIRST_ARRIVAL);
    setNightsInput(q.get("nights") ?? "");
    setRoomsInput(q.get("rooms") ?? "");
    setAskingInput(q.get("rate") ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const defaults = useAnalytic(
    hotel,
    hydrated,
    useCallback((h: string) => fetchM2Defaults(h, FIRST_ARRIVAL), []),
  );
  const maxArrival = defaults.data?.max_arrival_date ?? "2017-12-29";
  const arrivalOk = arrival >= FIRST_ARRIVAL && arrival <= maxArrival;

  const params = {
    hotel,
    arrival_date: arrival,
    nights: nights ?? 0,
    rooms: roomCount ?? 0,
    ...(asking != null && asking >= 1 ? { rate: asking } : {}),
    ...(extra ? { extra_spend: extra } : {}),
    ...(cost ? { service_cost: cost } : {}),
  } as M2Params;
  const key = JSON.stringify(params);
  const stale = result != null && answeredKey !== key;

  async function work() {
    if (nights == null || roomCount == null) return;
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

  const stay = nights != null ? stayRange(arrival, nights) : null;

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
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nights" htmlFor="gq-nights" hint={nightsInput !== "" && nights == null ? "1 to 30." : undefined}>
          <Input id="gq-nights" type="number" min={1} max={30} step={1} inputMode="numeric" value={nightsInput} onChange={(e) => setNightsInput(e.target.value)} aria-invalid={nightsInput !== "" && nights == null} className="h-10 font-medium" />
        </Field>
        <Field label="Rooms asked for" htmlFor="gq-rooms" hint={roomsInput !== "" && roomCount == null ? `1 to ${capacity - 1}.` : undefined}>
          <Input id="gq-rooms" type="number" min={1} max={capacity - 1} step={1} inputMode="numeric" value={roomsInput} onChange={(e) => setRoomsInput(e.target.value)} aria-invalid={roomsInput !== "" && roomCount == null} className="h-10 font-medium" />
        </Field>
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
      <Button onClick={work} disabled={running || !hydrated || !arrivalOk || nights == null || roomCount == null} className="h-10 w-full gap-2">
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
          {!result.quiet_stay && curve && curve.points.length > 1 && !result.all_rooms_fit ? (
            <Card id="rates-by-size" className={cn("scroll-mt-24", (stale || running) && "opacity-60")}>
              <CardHeader>
                <CardTitle>Lowest rate per room, by group size</CardTitle>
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
  if (!result.quiet_stay && result.decisive_night && result.nights > 1) rows.push({ label: "Busiest night", hint: "it sets the rate; moving the dates gives a lower quote", value: weekday(result.decisive_night) });

  return (
    <>
      {result.quiet_stay ? (
        <Answer dim={dim} label="Start the talk at" value={formatEuro(result.reference_rate, { decimals: 2 })} unit="per room per night" status={{ tone: "good", text: "Plenty of empty rooms" }}>
          What individual guests pay these nights. {stay}.
        </Answer>
      ) : (
        <Answer dim={dim} label="Do not go below" value={formatEuro(result.floor_rate, { decimals: 2 })} unit="per room per night" status={offer ? { tone: offer.tone, text: result.all_rooms_fit ? "Offer is fine" : fit === 0 ? "Offer too low" : "Offer covers part" } : undefined}>
          Below this, the group earns less than the individual guests it pushes out. Start the talk at{" "}
          <b className="text-foreground">{formatEuro(result.reference_rate, { decimals: 2 })}</b>, what individual guests pay these nights. {stay}.
        </Answer>
      )}
      <QuoteNext result={result} />
      {rows.length ? <Facts dim={dim} rows={rows} /> : null}
    </>
  );
}

function QuoteNext({ result }: { result: M2Result }) {
  const euro = (v: number) => formatEuro(v, { decimals: 2 });
  const ref = result.reference_rate;
  const floor = result.floor_rate;
  const offer = result.p_L;
  const fit = result.max_rooms_at_rate;
  const keep = { href: "#keep-request", cta: "Keep request" };
  let next: Next | null = null;
  if (result.quiet_stay) {
    const empty = result.nights_detail.length ? Math.max(0, Math.floor(Math.min(...result.nights_detail.map((n) => result.capacity - n.forecast_rooms)))) : null;
    const emptyText = empty != null ? `At least ${formatNumber(empty)} rooms are expected to stay empty on each of these nights, and the group asks for ${formatNumber(result.rooms)}.` : `Plenty of rooms are expected to stay empty on these nights.`;
    if (offer != null) {
      const below = Math.round(((ref - offer) / ref) * 100);
      const total = offer * result.rooms * result.nights;
      next = {
        why: `The group offers ${euro(offer)} a room, ${below > 0 ? `${below}% below` : "at or above"} the ${euro(ref)} individual guests pay. ${emptyText}`,
        means: `The group pushes no guest out, so its ${formatEuro(total, { decimals: 0 })} (${formatNumber(result.rooms)} rooms × ${formatNumber(result.nights)} ${result.nights === 1 ? "night" : "nights"} × ${euro(offer)}) is money the empty rooms would not earn otherwise.`,
        text: below > 0 ? `Ask for more than ${euro(offer)} first, since ${euro(ref)} is the usual rate; if the group will not move, keep the request.` : "Keep the request to compare it with other groups that want these dates.",
        ...keep,
      };
    } else {
      next = {
        why: emptyText,
        means: "The group pushes no guest out, so every euro above your cost of servicing a room is extra money.",
        text: `Start at ${euro(ref)}. When the group names its rate, enter it to see what it comes to.`,
      };
    }
  } else if (offer != null && fit != null) {
    const below = Math.round(((ref - offer) / ref) * 100);
    if (result.all_rooms_fit) {
      next = {
        why: `The group offers ${euro(offer)}, ${below > 0 ? `${below}% below` : "at or above"} the ${euro(ref)} individual guests pay, and above the lowest rate of ${euro(floor)}.`,
        means: `At that rate all ${formatNumber(result.rooms)} rooms are worth giving.`,
        text: "Keep the request to compare it with other groups that want these dates.",
        ...keep,
      };
    } else if (fit === 0) {
      next = {
        why: `${euro(offer)} is below the lowest rate of ${euro(floor)} for ${formatNumber(result.rooms)} rooms.`,
        means: "At that rate every room given earns less than the individual guest it pushes out.",
        text: `Ask at least ${formatEuro(Math.ceil(floor), { decimals: 0 })}, or offer fewer rooms.`,
        href: "#rates-by-size",
        cta: "See by group size",
      };
    } else {
      next = {
        why: `At ${euro(offer)} only ${formatNumber(fit)} of the ${formatNumber(result.rooms)} rooms are worth giving.`,
        means: "Beyond that, the group earns less than the individual guests it pushes out.",
        text: `Offer ${formatNumber(fit)} rooms at ${euro(offer)}, or ask at least ${formatEuro(Math.ceil(floor), { decimals: 0 })} for all ${formatNumber(result.rooms)}.`,
        href: "#rates-by-size",
        cta: "See by group size",
      };
    }
  } else {
    next = {
      why: `For ${formatNumber(result.rooms)} rooms the lowest rate is ${euro(floor)}, against ${euro(ref)} that individual guests pay.`,
      means:
        floor < 0.5 * ref
          ? "The lowest rate is low because few individual guests are pushed out: it is a limit, not a rate to quote."
          : "Any rate between the two is worth taking, and the lower you go the less these nights earn.",
      text: "Start the talk at the individual rate. When the group names its rate, enter it to see how many rooms it covers.",
    };
  }
  return next ? <NextStep next={next} /> : null;
}

function QuoteNotes({ result }: { result: M2Result }) {
  const used = result.pickup_share;
  return (
    <Tip icon={<FileText className="size-4" aria-hidden="true" />}>
      <p className="font-medium text-foreground">Before you send the quote</p>
      {!result.quiet_stay && result.pickup_basis && Math.round(used * 10) < 10 ? (
        <p>
          Groups this far ahead usually fill about {formatNumber(used * 10, 0)} of every 10 rooms they hold, so the lowest rate already counts on {formatNumber(used * 10, 0)}.
        </p>
      ) : null}
      <p>Put a cut-off date (when unused rooms go back on sale) and a charge for unused rooms in the contract.</p>
    </Tip>
  );
}
