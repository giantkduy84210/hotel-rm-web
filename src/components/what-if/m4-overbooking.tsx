"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CalendarRange } from "lucide-react";
import { fetchArrivalsCheck, fetchOverview, runM4 } from "@/lib/api";
import type { ArrivalsCheck, Hotel, M4Params, M4Result, MonthAhead } from "@/lib/types";
import { formatEuro, formatNumber } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { Answer, Facts, Field, MonthPicker, PLAN_MONTHS, TaskLayout, Tip, Waiting } from "@/components/decision/kit";
import { WalkCost } from "@/components/decision/walk-cost";
import { useWalkCost } from "@/hooks/use-walk-cost";
import { SaveDecision } from "@/components/decision/save-decision";
import { Skeleton } from "@/components/ui/skeleton";

export { PLAN_MONTHS } from "@/components/decision/kit";

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();
  const [month, setMonth] = useState(9);
  /* a link from the Overview may name the month (?month=9..12) */
  useEffect(() => {
    const m = Number(new URLSearchParams(window.location.search).get("month"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the link; the URL is not available during SSR
    if (m >= 9 && m <= 12) setMonth(m);
  }, []);
  const [walkCostMultiple, setWalkCostMultiple] = useWalkCost();
  const [costInput, setCostInput] = useState("");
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
    fetchOverview(hotel)
      .then((o) => live && setMonths(o.months_ahead))
      .catch(() => live && setMonths([]));
    return () => {
      live = false;
    };
  }, [hydrated, hotel]);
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
      <WalkCost multiple={walkCostMultiple} onChange={setWalkCostMultiple} rate={result?.adr ?? null} />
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
            label={`Every night of ${monthLabel}, take at most`}
            value={formatNumber(result.B_star)}
            unit="bookings"
            status={{ tone: "neutral", text: `${formatNumber(result.overbooking_level)} more than your ${formatNumber(rooms)} rooms` }}
          >
            Some guests cancel late or do not come. Taking a few more bookings than rooms fills the rooms they leave empty.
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
          {me ? (
            <Facts
              dim={running}
              title={`What it means over ${monthLabel}, if the hotel fills`}
              rows={[
                ...(filled
                  ? [{ label: `Nights that filled up in ${Number(filled.month.slice(0, 4)) - 1}`, hint: "the limit only matters on these nights", value: `${filled.full_nights_last_year} of ${filled.days}`, tone: (filled.full_nights_last_year < 10 ? "warn" : "neutral") as "warn" | "neutral" }]
                  : []),
                { label: "Extra revenue", hint: "against taking only as many bookings as rooms, after the cost of moving guests", value: `+${formatEuro(me.extra_revenue)}`, tone: "good" },
                { label: "Nights when a guest has to be moved", value: `about ${formatNumber(me.walk_nights, 0)} of ${me.days}` },
                { label: "Guests moved to another hotel", value: `about ${formatNumber(me.walked_guests, 0)}` },
                { label: "Cost of moving them", hint: "already taken off the extra revenue", value: formatEuro(me.walk_fees) },
              ]}
            />
          ) : null}
          {filled && filled.full_nights_last_year < 10 ? (
            <Tip icon={<AlertTriangle className="size-4" aria-hidden="true" />}>
              Only <b>{filled.full_nights_last_year} of {filled.days}</b> nights filled up in {monthLabel.split(" ")[0]} last year, so this limit will rarely apply.
              The figures above are what you would gain if every night filled; expect much less.
            </Tip>
          ) : null}
          <Tip icon={<CalendarRange className="size-4" aria-hidden="true" />}>
            On peak nights (events, holidays) check the night on its own in <b>Coming nights</b>.
          </Tip>
        </>
      )}
    </TaskLayout>
  );
}
