"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { fetchArrivalsCheck, fetchOverview, runM4 } from "@/lib/api";
import type { ArrivalsCheck, Hotel, M4Params, M4Result, MonthAhead } from "@/lib/types";
import { formatEuro, formatNumber } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useWalkCost } from "@/hooks/use-booking-costs";
import { useNightLevels } from "@/hooks/use-night-levels";
import { NextStep, type Next } from "@/components/next-step";
import { AdornedInput } from "@/components/adorned-input";
import { WalkCost } from "@/components/decision/walk-cost";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { Answer, Facts, Field, MonthPicker, PLAN_MONTHS, TaskLayout, Waiting } from "@/components/decision/kit";
import { SaveDecision } from "@/components/decision/save-decision";
import { Skeleton } from "@/components/ui/skeleton";

export { PLAN_MONTHS } from "@/components/decision/kit";

/** Chance that no more than `rooms` of `n` bookings arrive, each arriving with chance `p`. */
function chanceAtMost(rooms: number, n: number, p: number): number {
  let term = Math.pow(1 - p, n);
  let sum = term;
  for (let k = 0; k < rooms; k++) {
    term *= ((n - k) / (k + 1)) * (p / (1 - p));
    sum += term;
  }
  return Math.min(1, sum);
}

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();
  const [month, setMonth] = useState(9);
  /* a link from the Overview may name the month (?month=9..12) */
  useEffect(() => {
    const m = Number(new URLSearchParams(window.location.search).get("month"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the link; the URL is not available during SSR
    if (m >= 9 && m <= 12) setMonth(m);
  }, []);
  const walk = useWalkCost();
  const [costInput, setCostInput] = useState("");
  const { levels } = useNightLevels();
  const walkCostMultiple = walk.multiple;
  const [result, setResult] = useState<M4Result | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cost = Number(costInput) > 0 ? Number(costInput) : 0;
  const capacity = hotels.find((h) => h.code === hotel)?.capacity ?? result?.capacity ?? null;
  const monthLabel = PLAN_MONTHS.find((m) => m.month === month)?.label ?? "";

  const params: M4Params = { hotel, month, year: 2017, walk_cost_multiple: walkCostMultiple, ...(cost ? { service_cost: cost } : {}) };
  const key = JSON.stringify(params);
  const requestId = useRef(0);
  const [check, setCheck] = useState<ArrivalsCheck | null>(null);
  const [months, setMonths] = useState<MonthAhead[]>([]);

  /* How many nights of each month filled up last year: the limit only
     matters on those nights. */
  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    fetchOverview(hotel, levels.full)
      .then((o) => live && setMonths(o.months_ahead))
      .catch(() => live && setMonths([]));
    return () => {
      live = false;
    };
  }, [hydrated, hotel, levels.full]);
  const filled = months.find((m) => Number(m.month.slice(5, 7)) === month);

  /* Are guests arriving more often lately than in the years the limit is
     drawn from? If so, the limit is too high and the hotel risks moving
     guests. */
  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    fetchArrivalsCheck(hotel, month, walkCostMultiple)
      .then((c) => live && setCheck(c))
      .catch(() => live && setCheck(null));
    return () => {
      live = false;
    };
  }, [hydrated, hotel, month, walkCostMultiple]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      const mine = ++requestId.current;
      setRunning(true);
      setError(null);
      runM4(JSON.parse(key) as M4Params)
        .then((d) => mine === requestId.current && setResult(d))
        .catch((e: unknown) => mine === requestId.current && setError(e instanceof Error ? e.message : "The limit could not be worked out."))
        .finally(() => mine === requestId.current && setRunning(false));
    }, 350);
    return () => clearTimeout(timer);
  }, [hydrated, key]);

  const inputs = (
    <>
      <MonthPicker value={month} onChange={setMonth} />
      <WalkCost level={walk.level} times={walk.times} onChange={walk.setLevel} rate={result?.adr ?? null} />
      <Field label="Cost of servicing a room (optional)" htmlFor="m4-cost" hint="Cleaning, laundry, amenities, per night.">
        <AdornedInput id="m4-cost" adornment="€" type="number" min={0} step={1} inputMode="decimal" placeholder="0" value={costInput} onChange={(e) => setCostInput(e.target.value)} className="[&_input]:h-10" />
      </Field>
      {error ? <ErrorNote message={error} /> : null}
    </>
  );

  if (!result) {
    return (
      <TaskLayout inputs={inputs}>
        {running ? <Skeleton className="h-64 w-full rounded-2xl" /> : <Waiting>Pick a month.</Waiting>}
      </TaskLayout>
    );
  }

  const me = result.month_effect;
  const rooms = capacity ?? result.capacity;
  const monthName = monthLabel.split(" ")[0];
  const arrive = Math.round(result.showup_probability * 100);
  const fullN = filled?.full_nights_last_year ?? null;
  const lastYear = filled ? Number(filled.month.slice(0, 4)) - 1 : null;
  /* The month figures assume every night fills; scale them to the nights that
     filled last year. */
  const per = me && fullN != null ? { days: me.days, n: fullN } : null;
  const scaled = me && per ? (v: number) => (v / per.days) * per.n : null;
  const gain = me && scaled ? scaled(me.extra_revenue) : null;
  const next: Next | null =
    fullN == null || !me
      ? null
      : fullN === 0
        ? {
            why: `No night of ${monthName} filled up last year.`,
            means: "A booking limit only matters on nights that fill, so it would not have changed anything.",
            text: "Spend the effort on the rate or on groups instead.",
            href: `/pricing?month=${month}`,
            cta: "Rate for a month",
          }
        : fullN < 10
          ? {
              why: `${monthName} had ${fullN} full ${fullN === 1 ? "night" : "nights"} of ${me.days} last year. On about ${Math.round(result.p_walk_at_least_one * 100)} of every 100 full nights at least one guest has to be moved.`,
              means: `The limit will rarely apply: it is worth about ${formatEuro(gain ?? 0)} over the month, not the figure for a month that fills.`,
              text: "Set the rate first, then hand the limit to reservations for the few nights that do fill.",
              href: `/pricing?month=${month}`,
              cta: "Rate for a month",
            }
          : {
              why: `${monthName} had ${fullN} full nights of ${me.days} last year. On about ${Math.round(result.p_walk_at_least_one * 100)} of every 100 full nights at least one guest has to be moved, at about ${formatEuro(result.walk_cost)} each.`,
              means: `The rooms the limit fills are worth more than moving those guests: about ${formatEuro(gain ?? 0)} over ${fullN} full nights.`,
              text: `Give ${result.B_star} to reservations as the limit for ${monthName}, and look at the nearly full nights one by one.`,
              href: "/nights",
              cta: "Coming nights",
            };

  return (
    <TaskLayout inputs={inputs}>
      <ResultWarnings warnings={result.warnings} />
      {result.hit_scan_bound ? (
        <Answer label={`Bookings to take in ${monthLabel}`} value="Check by hand" status={{ tone: "warn", text: "Too many cancellations" }}>
          So many bookings cancel in this month that no sensible limit comes out. Set the limit night by night.
        </Answer>
      ) : (
        <>
          <Answer
            dim={running}
            label={`A week before each night of ${monthLabel}, hold at most`}
            value={formatNumber(result.B_star)}
            unit="bookings"
            status={{ tone: "neutral", text: `${formatNumber(result.overbooking_level)} more than your ${formatNumber(rooms)} rooms` }}
          >
            About {arrive} in 100 bookings held a week ahead arrive. At {formatNumber(result.B_star)}, about {Math.round(result.p_walk_at_least_one * 10)} nights in 10 a guest has to be moved and about{" "}
            {Math.round(chanceAtMost(rooms - 1, result.B_star, result.showup_probability) * 10)} in 10 still end with an empty room; one more booking would move guests more often than it fills rooms.
            <span className="mt-1 block text-[13px] text-muted-foreground">Closer to the night the limit is lower: see each night in Coming nights.</span>
            <SaveDecision
              className="mt-4"
              hotel={hotel}
              screen="Booking limits"
              summary={`${monthLabel}: take at most ${result.B_star} bookings a night (${rooms} rooms)`}
              details={{ month, limit: result.B_star, rooms, walk_cost_multiple: walkCostMultiple }}
            />
          </Answer>
          {check?.shifted && check.recent_per_100 != null && check.year_before_per_100 != null ? (
            <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-[14px] leading-relaxed text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <b>Guests are arriving more often than before.</b> Since {new Date(`${check.from}T00:00:00`).toLocaleDateString("en-GB", { month: "long" })},{" "}
                {check.recent_per_100} in 100 bookings held a week ahead arrived, against {check.year_before_per_100} in 100 a year earlier.
                If that continues, take about{" "}
                <b>{formatNumber(Math.max(rooms, result.B_star - (check.limit - check.limit_if_shift_holds)))}</b> bookings a night instead of{" "}
                {formatNumber(result.B_star)}, or more guests will have to be moved.
              </div>
            </div>
          ) : null}
          {next ? <NextStep next={next} /> : null}
          {me && per && scaled && per.n > 0 ? (
            <Facts
              dim={running}
              title={`If ${monthName} fills like ${lastYear} (${per.n} full ${per.n === 1 ? "night" : "nights"})`}
              rows={[
                {
                  label: "Extra revenue",
                  hint: `about ${formatEuro(me.extra_revenue / per.days)} a full night, against taking only as many bookings as rooms, after the cost of moving guests`,
                  value: `+${formatEuro(scaled(me.extra_revenue))}`,
                  tone: "good",
                },
                { label: "Nights when a guest has to be moved", value: `about ${formatNumber(scaled(me.walk_nights), 0)} of the ${per.n}` },
                { label: "Guests moved to another hotel", value: `about ${formatNumber(scaled(me.walked_guests), 0)}` },
                { label: "Cost of moving them", value: formatEuro(scaled(me.walk_fees)) },
              ]}
            />
          ) : null}
        </>
      )}
    </TaskLayout>
  );
}
