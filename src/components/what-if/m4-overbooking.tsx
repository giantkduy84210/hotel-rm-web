"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { runM4 } from "@/lib/api";
import type { Hotel, M4Params, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { ChartSkeleton } from "@/components/loading";
import { M4ProfitCurve } from "@/components/charts/m4-profit-curve";
import { WalkCostField } from "@/components/what-if/walk-cost-field";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

/** Months a manager can plan from today (31 Aug 2017): Sep-Dec 2017. */
export const PLAN_MONTHS = [
  { month: 9, label: "September 2017" },
  { month: 10, label: "October 2017" },
  { month: 11, label: "November 2017" },
  { month: 12, label: "December 2017" },
];

const cap = "text-xs font-medium uppercase tracking-wide text-muted-foreground";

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
  const monthName = PLAN_MONTHS.find((m) => m.month === month)?.label ?? "";

  const params: M4Params = { hotel, month, year: 2017, walk_cost_multiple: walkCostMultiple, ...(cost ? { service_cost: cost } : {}) };
  const key = JSON.stringify(params);
  const requestId = useRef(0);

  /* A light calculation: the answer follows the inputs after a short pause. */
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
    }, 400);
    return () => clearTimeout(timer);
  }, [hydrated, key]);

  const me = result?.month_effect;
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr_1fr]">
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
              <p className={cap}>Month to plan</p>
              <div className="grid grid-cols-2 gap-2">
                {PLAN_MONTHS.map((m) => (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => setMonth(m.month)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] font-medium transition-colors",
                      month === m.month ? "border-primary/50 bg-primary/10 text-primary-ink" : "bg-background hover:border-primary/40",
                    )}
                  >
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl border bg-muted/30 p-4">
              <WalkCostField multiple={walkCostMultiple} onChange={setWalkCostMultiple} rate={result?.adr ?? null} />
            </div>
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
              <Label htmlFor="m4-cost" className={cap}>
                Cost of servicing a room <span className="normal-case tracking-normal">(optional)</span>
              </Label>
              <AdornedInput id="m4-cost" adornment="€" type="number" min={0} step={1} inputMode="decimal" placeholder="0" value={costInput} onChange={(e) => setCostInput(e.target.value)} className="[&_input]:h-10 [&_input]:bg-background" />
              <p className="text-[12px] text-muted-foreground">Cleaning, laundry, amenities per night. Same figure as in the group quote.</p>
            </div>
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {running && !result ? (
        <>
          <Skeleton className="h-40 w-full rounded-xl" />
          <ChartSkeleton height={240} />
        </>
      ) : null}
      {result && me ? (
        <div className={cn("space-y-4 transition-opacity duration-300", running && "opacity-60")}>
          <ResultWarnings warnings={result.warnings} />
          <Card>
            <CardContent className="space-y-4">
              {result.hit_scan_bound ? (
                <div className="flex items-start gap-3">
                  <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn-ink" />
                  <p className="text-[15px] font-semibold text-foreground">
                    In {monthName} so many bookings cancel that no sensible limit is reached. Check this month by hand.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <p className={cap}>Every night of {monthName}, take at most</p>
                    <p className="mt-1 text-[44px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                      {formatNumber(result.B_star)} <span className="text-[18px] font-medium text-muted-foreground">bookings</span>
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      for {formatNumber(capacity ?? result.capacity)} rooms ({formatNumber(result.overbooking_level)} more than the rooms you have).
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Tile label="Extra revenue in the month" value={`+${formatEuro(me.extra_revenue)}`} sub="against taking only as many bookings as rooms, after the fees" tone="up" />
                    <Tile label="Nights with a guest to move" value={`about ${formatNumber(me.walk_nights, 0)}`} sub={`of ${me.days} nights`} />
                    <Tile label="Guests to move" value={`about ${formatNumber(me.walked_guests, 0)}`} sub="in the whole month" />
                    <Tile label="Cost of moving them" value={formatEuro(me.walk_fees)} sub="already taken off the extra revenue" />
                  </div>
                  <p className="text-[12px] text-muted-foreground">
                    Estimates, assuming every night is booked up to the limit.
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border bg-card p-4 text-[13px] leading-relaxed">
              <p className="mb-1.5 font-semibold text-foreground">How to use it</p>
              <p>One limit for the whole month. On peak nights (events, holidays) look at the night on its own. Guests staying several nights are counted like one-night guests.</p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-4 text-[13px] leading-relaxed">
              <p className="mb-1.5 font-semibold text-foreground">Not included</p>
              <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                <li>Limits by day or by room type</li>
                {!result.service_cost ? <li>Your cost of servicing each room (enter it above)</li> : null}
                <li>The real cost of moving a guest: 1.5 times the rate is our assumption</li>
              </ul>
            </div>
          </div>

          <details className="rounded-xl border bg-card px-4 py-3">
            <summary className="cursor-pointer select-none text-[13px] font-medium text-foreground">For analysts: the numbers behind the limit</summary>
            <div className="mt-3 space-y-3 text-[13px]">
              <p className="text-muted-foreground">
                Bookings still on the books {result.cutoff_days} days before arrival that finally arrived (not cancelled) in {result.month_name},
                past years: {formatNumber(result.kept)} of {formatNumber(result.on_books)} ({formatPercent(result.showup_probability * 100, 2)}).
                Room rate {formatEuro(result.adr, { decimals: 2 })}, walk cost {formatEuro(result.walk_cost, { decimals: 2 })}, critical ratio {formatNumber(result.critical_ratio, 4)}.
                Per night: expected profit {formatEuro(result.expected_profit)}, probability of at least one walk {formatPercent(result.p_walk_at_least_one * 100, 1)},
                expected walks {formatNumber(result.expected_walks, 2)}. Monte Carlo ({formatNumber(result.mc.reps)} nights): mean {formatEuro(result.mc.profit_mean)},
                95% range {formatEuro(result.mc.profit_ci95[0])}–{formatEuro(result.mc.profit_ci95[1])}. Binomial newsvendor.
              </p>
              <M4ProfitCurve capacity={result.capacity} bStar={result.B_star} showupProbability={result.showup_probability} adr={result.adr - result.service_cost} walkCost={result.walk_cost} flagged={result.hit_scan_bound} />
            </div>
          </details>
        </div>
      ) : null}
    </div>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "up" }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-[22px] font-semibold tabular-nums", tone === "up" ? "text-up-ink" : "text-foreground")}>{value}</p>
      <p className="text-[11px] text-muted-foreground">{sub}</p>
    </div>
  );
}
