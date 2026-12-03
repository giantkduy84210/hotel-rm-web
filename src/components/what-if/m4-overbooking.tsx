"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { MiniStepper } from "@/components/what-if/fields";
import { cn } from "cn";
import { fetchMonthlySummary, fetchShowupRates, runM4 } from "@/lib/api";
import type { Hotel, M4Params, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { MONTHS, monthLabel } from "@/lib/months";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M4ProfitCurve } from "@/components/charts/m4-profit-curve";
import { ToggleGroup } from "@/components/olap/toggle-group";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* Cost of walking a guest, as a multiple of the month's average rate. */
const WALK_COST_PRESETS = [
  { value: "1.25", label: "×1.25" },
  { value: "1.5", label: "×1.5" },
  { value: "2", label: "×2" },
];

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();

  const [month, setMonth] = useState(8);
  const [cutoff, setCutoff] = useState(7);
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
    if (!hydrated) return;
    const timer = setTimeout(run, 600);
    return () => clearTimeout(timer);
    // run only reads currentParams
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, currentParams]);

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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr]">
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <Label htmlFor="m4-month" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Month</Label>
              <Select
                value={String(month)}
                items={Object.fromEntries(MONTHS.map((m) => [String(m.value), m.label]))}
                onValueChange={(v) => {
                  if (v != null) setMonth(Number(v));
                }}
              >
                <SelectTrigger id="m4-month" className="h-10 w-full bg-background font-medium" aria-label="Month">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m) => (
                    <SelectItem key={m.value} value={String(m.value)}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <Label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Decide how many days ahead
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium normal-case leading-none text-muted-foreground"
                          aria-label="How the decision lead works"
                        >
                          i
                        </button>
                      }
                    />
                    <TooltipContent side="top" className="max-w-[260px] text-xs normal-case leading-relaxed">
                      Today is this many days before the guests arrive. The limit is for a night in the chosen month, using how many guests with a booking at this point really showed up. Closer to arrival, fewer guests are missing, so the limit is lower.
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </Label>
              <span className="flex items-center gap-2">
                <MiniStepper label="Days ahead of arrival" value={cutoff} min={1} max={30} onChange={setCutoff} />
                <span className="text-xs text-muted-foreground">days</span>
              </span>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <Label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Cost of walking a guest
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium normal-case leading-none text-muted-foreground"
                          aria-label="What the walk cost covers"
                        >
                          i
                        </button>
                      }
                    />
                    <TooltipContent side="top" className="max-w-[260px] text-xs normal-case leading-relaxed">
                      Compensation and goodwill per walked guest, as a multiple of the month&apos;s average rate. Default 1.5×.
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </Label>
              <div className="flex items-center gap-2">
                <ToggleGroup
                  ariaLabel="Cost of walking a guest"
                  options={WALK_COST_PRESETS}
                  value={String(walkCostMultiple)}
                  onChange={(v) => setWalkCostMultiple(Number(v))}
                  className="min-w-0 flex-1 bg-background"
                />
                <span className="flex shrink-0 items-center gap-1">
                  <span className="text-xs text-muted-foreground">×</span>
                  <input
                    type="number"
                    min={0.5}
                    max={5}
                    step={0.05}
                    value={walkCostMultiple}
                    onChange={(e) => {
                      if (e.target.value === "") return;
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) {
                        setWalkCostMultiple(Math.min(5, Math.max(0.5, Math.round(v * 100) / 100)));
                      }
                    }}
                    aria-label="Walk-cost multiple"
                    className="h-9 w-16 rounded-md border border-input bg-background px-2 text-center text-[13px] font-semibold tabular-nums text-foreground outline-none focus-visible:border-primary"
                  />
                </span>
              </div>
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
