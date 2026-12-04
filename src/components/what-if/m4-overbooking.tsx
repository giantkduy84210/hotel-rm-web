"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { fetchMonthlySummary, fetchShowupRates, runM4 } from "@/lib/api";
import type { Hotel, M4Params, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { monthLabel } from "@/lib/months";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M4ProfitCurve } from "@/components/charts/m4-profit-curve";
import { ArrivalNightField, DATA_TODAY, addIsoDays, arrivalTiming } from "@/components/what-if/arrival-night-field";
import { WalkCostField } from "@/components/what-if/walk-cost-field";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();

  const [arrival, setArrival] = useState(addIsoDays(DATA_TODAY, 7));
  const { month, cutoff, valid: validArrival } = arrivalTiming(arrival);
  const [walkCostMultiple, setWalkCostMultiple] = useState(1.5);

  const [lastRun, setLastRun] = useState<M4Result | null>(null);
  const [, setLastRunParams] = useState<M4Params | null>(null);

  // Keep the old result visible when an input changes, but mark it stale.
  const result = lastRun;
  /* With exactly C bookings nobody can be walked, so expected income is
     r × C × p (E[show-ups] = C·p). The gain is what the extra bookings add. */
  const gainVsNoOverbooking = result
    ? result.expected_profit -
      result.adr * result.capacity * result.showup_probability
    : 0;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Live context — fetched once per hotel, read for the selected month. */
  const monthly = useAnalytic(hotel, hydrated, fetchMonthlySummary);
  const showup = useAnalytic(
    hotel,
    hydrated,
    useCallback((h: string) => fetchShowupRates(h, cutoff), [cutoff]),
  );
  const monthSummary = monthly.data?.rows.find((r) => r.month === month) ?? null;
  const monthShowup = showup.data?.rows.find((r) => r.month === month) ?? null;
  const hotelCapacity =
    hotels.find((h) => h.code === hotel)?.capacity ?? result?.capacity ?? null;
  const rateUsed = monthSummary?.avg_adr ?? null;
  const walkCost =
    rateUsed != null ? walkCostMultiple * rateUsed : null;

  const currentParams = useMemo<M4Params>(
    () => ({
      hotel,
      month,
      cutoff,
      walk_cost_multiple: walkCostMultiple,
    }),
    [hotel, month, cutoff, walkCostMultiple],
  );

  const requestId = useRef(0);
  const run = () => {
    setRunning(true);
    setError(null);
    const mine = ++requestId.current;
    const params = currentParams;
    runM4(params)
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
        setRunning(false);
      });
  };

  useEffect(() => {
    if (!hydrated || !validArrival) return;
    const timer = setTimeout(run, 600);
    return () => clearTimeout(timer);
    // run only reads currentParams
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, validArrival, currentParams]);

  const fact = (label: string, value: string) => (
    <div className="flex items-baseline justify-between gap-3 rounded-md border bg-background px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <b className="text-[13px] font-semibold tabular-nums text-foreground">{value}</b>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* ── The question ───────────────────────────────────────── */}
      <Card>
        <CardContent className="space-y-4">
          <ArrivalNightField id="m4-arrival" arrival={arrival} onChange={setArrival} />
          <div className="grid gap-3">
            <div className="rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <WalkCostField
                multiple={walkCostMultiple}
                onChange={setWalkCostMultiple}
                rate={rateUsed}
              />
            </div>
          </div>


          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {fact(`Rate used (${monthLabel(month)} ADR)`, rateUsed != null ? formatEuro(rateUsed, { decimals: 2 }) : "—")}
            {fact(`Show-up rate (${cutoff} days ahead)`, monthShowup?.showup_rate != null ? formatPercent(monthShowup.showup_rate * 100, 1) : "—")}
            {fact("Capacity", hotelCapacity != null ? `${formatNumber(hotelCapacity)} rooms` : "—")}
            {fact("Walk cost per guest", walkCost != null ? formatEuro(walkCost, { decimals: 2 }) : "—")}
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── The answer ──────────────────────────────────────────── */}
      <div className={cn("space-y-4 transition-opacity duration-300", running && result && "opacity-60")}>
        {running && !result ? (
          <>
            <Skeleton className="h-40 w-full rounded-xl" />
            <StatGridSkeleton cells={3} />
            <ChartSkeleton height={320} />
          </>
        ) : null}

        {result ? (
          <ResultWarnings warnings={result.warnings} />
        ) : null}

        {result ? (
          <>
            {/* The answer */}
            <Card>
              <CardContent>
                {result.hit_scan_bound ? (
                  <div className="flex items-start gap-3">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn-ink" />
                    <div>
                      <p className="text-[15px] font-semibold text-foreground">
                        No best limit found
                      </p>
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        Profit keeps rising up to {formatNumber(result.B_star)}{" "}
                        bookings, the most the model checks. At this show-up
                        rate, turning a guest away never pays off.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                  <div className="space-y-5">
                    <div>
                      <p className="text-[13px] font-medium text-muted-foreground">
                        Accept up to
                      </p>
                      <p className="mt-1 text-[48px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                        {formatNumber(result.B_star)}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        About{" "}
                        {formatNumber(
                          Math.round(
                            result.B_star * (1 - result.showup_probability),
                          ),
                        )}{" "}
                        of them are expected not to show up.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-lg border bg-muted/30 p-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Gain from overbooking
                        </p>
                        <p className="mt-1 text-[22px] font-semibold tabular-nums text-up-ink">
                          +{formatEuro(gainVsNoOverbooking)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          per night vs {formatNumber(result.capacity)} bookings
                        </p>
                      </div>
                      <div className="rounded-lg border bg-muted/30 p-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Extra bookings
                        </p>
                        <p className="mt-1 text-[22px] font-semibold tabular-nums text-primary-ink">
                          +{formatNumber(result.overbooking_level)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          above {formatNumber(result.capacity)} rooms
                        </p>
                      </div>
                      <div className="rounded-lg border border-primary/20 bg-primary/[0.06] p-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Expected income
                        </p>
                        <p className="mt-1 text-[22px] font-semibold tabular-nums text-primary-ink">
                          {formatEuro(result.expected_profit)}
                        </p>
                        <p
                          className="whitespace-nowrap text-[11px] text-muted-foreground"
                          title="2.5th–97.5th percentile of nightly profit across 20,000 simulated nights."
                        >
                          per night · 95% range{" "}
                          {formatEuro(result.mc.profit_ci95[0], { compact: true })}–
                          {formatEuro(result.mc.profit_ci95[1], { compact: true })}
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}
              </CardContent>
            </Card>

            <StatGrid cols={3}>
              <StatCard
                label="Guests arriving as planned"
                value={formatPercent(result.showup_probability * 100, 1)}
                dominant
                sub={
                  result.showup_override_used
                    ? "Your own estimate"
                    : `Based on ${formatNumber(result.kept)} of ${formatNumber(result.on_books)} bookings`
                }
              />
              <StatCard
                label="Chance of walking at least one guest"
                value={formatPercent(result.p_walk_at_least_one * 100, 1)}
                sub={
                  result.hit_scan_bound
                    ? "At the search limit"
                    : `Each walked guest costs ${formatEuro(result.walk_cost, { decimals: 2 })}`
                }
              />
              <StatCard
                label="Walked guests to expect"
                value={formatNumber(result.expected_walks, 2)}
                sub="Per arrival night"
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>Profit at each booking limit</CardTitle>
                <CardDescription>
                  {result.hotel} · {result.month_name} · decided{" "}
                  {result.cutoff_days} days ahead
                </CardDescription>
              </CardHeader>
              <CardContent>
                <M4ProfitCurve
                  capacity={result.capacity}
                  bStar={result.B_star}
                  showupProbability={result.showup_probability}
                  adr={result.adr}
                  walkCost={result.walk_cost}
                  flagged={result.hit_scan_bound}
                />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
