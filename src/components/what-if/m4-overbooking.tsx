"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarRange } from "lucide-react";
import { runM4 } from "@/lib/api";
import type { Hotel, M4Params, M4Result } from "@/lib/types";
import { formatEuro, formatNumber } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { Answer, Facts, Field, MonthPicker, PLAN_MONTHS, TaskLayout, Tip, Waiting } from "@/components/decision/kit";
import { WalkCost } from "@/components/decision/walk-cost";
import { Skeleton } from "@/components/ui/skeleton";

export { PLAN_MONTHS } from "@/components/decision/kit";

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();
  const [month, setMonth] = useState(9);
  const [walkCostMultiple, setWalkCostMultiple] = useState(1.5);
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
          </Answer>
          {me ? (
            <Facts
              dim={running}
              title={`What it means over ${monthLabel}`}
              rows={[
                { label: "Extra revenue", hint: "against taking only as many bookings as rooms, after the cost of moving guests", value: `+${formatEuro(me.extra_revenue)}`, tone: "good" },
                { label: "Nights when a guest has to be moved", value: `about ${formatNumber(me.walk_nights, 0)} of ${me.days}` },
                { label: "Guests moved to another hotel", value: `about ${formatNumber(me.walked_guests, 0)}` },
                { label: "Cost of moving them", hint: "already taken off the extra revenue", value: formatEuro(me.walk_fees) },
              ]}
            />
          ) : null}
          <Tip icon={<CalendarRange className="size-4" aria-hidden="true" />}>
            On peak nights (events, holidays) check the night on its own in <b>Coming nights</b>.
          </Tip>
        </>
      )}
    </TaskLayout>
  );
}
