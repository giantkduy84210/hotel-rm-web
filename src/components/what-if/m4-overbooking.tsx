"use client";

import { useMemo, useState } from "react";
import { Play, RefreshCw, TriangleAlert } from "lucide-react";
import { fetchMonthlySummary, fetchShowupRates, runM4 } from "@/lib/api";
import type { Hotel, M4Params, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { MONTHS, monthLabel } from "@/lib/months";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { HotelSelect } from "@/components/hotel-select";
import { AdornedInput } from "@/components/adorned-input";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { StaleResultNote } from "@/components/stale-result-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M4ProfitCurve } from "@/components/charts/m4-profit-curve";
import { ToggleGroup } from "@/components/olap/toggle-group";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* Cost of walking a guest, as a multiple of the month's average rate. */
const WALK_COST_PRESETS = [
  { value: "1", label: "×1" },
  { value: "1.5", label: "×1.5 · Default" },
  { value: "2", label: "×2" },
];

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [month, setMonth] = useState(8);
  const [cutoff, setCutoff] = useState(7);
  const [walkCostMultiple, setWalkCostMultiple] = useState(1.5);
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overridePct, setOverridePct] = useState("94.0");

  const [lastRun, setLastRun] = useState<M4Result | null>(null);
  const [lastRunParams, setLastRunParams] = useState<M4Params | null>(null);

  // Keep the old result visible when an input changes, but mark it stale.
  const result = lastRun;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Live context — fetched once per hotel, read for the selected month. */
  const monthly = useAnalytic(hotel, hydrated, fetchMonthlySummary);
  const showup = useAnalytic(hotel, hydrated, fetchShowupRates);
  const monthSummary = monthly.data?.rows.find((r) => r.month === month) ?? null;
  const monthShowup = showup.data?.rows.find((r) => r.month === month) ?? null;

  /* The override is entered in percent but sent as a probability. Blank is
     not a value; out-of-range values clamp to the model's 5–100% band and
     the form says so instead of silently switching to the estimate. */
  const overrideTyped =
    overridePct.trim() === "" ? Number.NaN : Number(overridePct);
  const overrideUsable =
    overrideEnabled && Number.isFinite(overrideTyped);
  const overrideClampedPct = Number.isFinite(overrideTyped)
    ? Math.min(100, Math.max(5, overrideTyped))
    : null;
  const overrideWasClamped =
    overrideUsable &&
    overrideClampedPct != null &&
    Math.abs(overrideClampedPct - overrideTyped) > 1e-9;

  const currentParams = useMemo<M4Params>(() => {
    const params: M4Params = {
      hotel,
      month,
      cutoff,
      walk_cost_multiple: walkCostMultiple,
    };
    if (overrideUsable && overrideClampedPct != null) {
      params.showup_override = overrideClampedPct / 100;
    }
    return params;
  }, [
    hotel,
    month,
    cutoff,
    walkCostMultiple,
    overrideUsable,
    overrideClampedPct,
  ]);

  const inputsDirty =
    lastRunParams != null &&
    JSON.stringify(lastRunParams) !== JSON.stringify(currentParams);

  const run = () => {
    setRunning(true);
    setError(null);
    const params = currentParams;
    runM4(params)
      .then((data) => {
        setLastRun(data);
        setLastRunParams(params);
        setRunning(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Model run failed.");
        setLastRun(null);
        setLastRunParams(null);
        setRunning(false);
      });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* ── Control panel ────────────────────────────────────────── */}
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Overbooking setup</CardTitle>
          <CardDescription>How many bookings should we accept?</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Hotel</Label>
            <HotelSelect hotels={hotels} value={hotel} onChange={setHotel} className="w-full" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="m4-month">Month</Label>
            <Select
              value={String(month)}
              items={Object.fromEntries(MONTHS.map((m) => [String(m.value), m.label]))}
              onValueChange={(v) => {
                if (v != null) setMonth(Number(v));
              }}
            >
              <SelectTrigger
                id="m4-month"
                className="w-full"
                aria-label="Month"
              >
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
            {monthShowup?.showup_rate != null ? (
              <p className="text-xs text-muted-foreground">
                Estimated from this month&apos;s booking history
              </p>
            ) : null}
          </div>

          <div className="space-y-2 border-t pt-5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="m4-cutoff" className="flex items-center gap-1.5">
                Days before arrival
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium leading-none text-muted-foreground"
                          aria-label="How the decision lead works"
                        >
                          i
                        </button>
                      }
                    />
                    <TooltipContent
                      side="top"
                      className="max-w-[240px] text-xs leading-relaxed"
                    >
                      The booking limit is decided this many days before
                      arrival; only bookings on the books by then count. 7 is
                      the default, 7–30 the usual revision window; model limit
                      1–30.
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </Label>
              <span className="flex items-center gap-1.5">
                <input
                  id="m4-cutoff"
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  value={cutoff}
                  onChange={(e) => {
                    if (e.target.value === "") return;
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      setCutoff(Math.min(30, Math.max(1, Math.round(v))));
                    }
                  }}
                  aria-label="Days before arrival"
                  className="h-8 w-16 rounded-lg border border-input bg-background px-2 text-right text-[13px] font-medium tabular-nums text-foreground outline-none focus-visible:border-primary"
                />
                <span className="text-xs text-muted-foreground">days</span>
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              1–30 days; 7 is the default.
            </p>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              Cost of walking a guest
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium leading-none text-muted-foreground"
                          aria-label="What the walk cost covers"
                        >
                          i
                        </button>
                      }
                  />
                  <TooltipContent
                    side="top"
                    className="max-w-[240px] text-xs leading-relaxed"
                  >
                    Compensation and goodwill lost per walked guest, as a
                    multiple of the month&apos;s average rate. Default 1.5×;
                    model range 0.5–5.0; the literature treats the walk cost as
                    subjective.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <ToggleGroup
              ariaLabel="Cost of walking a guest"
              options={WALK_COST_PRESETS}
              value={String(walkCostMultiple)}
              onChange={(v) => setWalkCostMultiple(Number(v))}
              className="w-full"
            />
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Custom</span>
              <span className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">×</span>
                <input
                  type="number"
                  min={0.5}
                  max={5}
                  step={0.1}
                  value={walkCostMultiple}
                  onChange={(e) => {
                    if (e.target.value === "") return;
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      setWalkCostMultiple(
                        Math.min(5, Math.max(0.5, Math.round(v * 10) / 10)),
                      );
                    }
                  }}
                  aria-label="Custom walk-cost multiple"
                  className="h-8 w-16 rounded-lg border border-input bg-background px-2 text-right text-[13px] font-medium tabular-nums text-foreground outline-none focus-visible:border-primary"
                />
              </span>
              <span className="text-xs text-muted-foreground">0.5–5.0</span>
            </div>
            {monthSummary?.avg_adr != null ? (
              <div className="rounded-lg border border-primary/20 bg-primary/[0.06] px-3 py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    Walk-cost basis
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-primary-ink">
                    {String(walkCostMultiple)} ×{" "}
                    {formatEuro(monthSummary.avg_adr, { decimals: 0 })}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {monthLabel(month)} average rate
                </p>
              </div>
            ) : null}
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-override">
                Your own estimate of arrivals
                <span className="ml-1 font-normal text-muted-foreground">
                  (optional)
                </span>
              </Label>
              <Switch
                id="m4-override"
                checked={overrideEnabled}
                onCheckedChange={(v) => setOverrideEnabled(Boolean(v))}
              />
            </div>
            {overrideEnabled ? (
              <>
                <AdornedInput
                  adornment="%"
                  side="right"
                  type="number"
                  min={5}
                  max={100}
                  step={0.1}
                  inputMode="decimal"
                  value={overridePct}
                  onChange={(e) => setOverridePct(e.target.value)}
                  aria-label="Your own estimate of arrivals, in percent"
                  aria-invalid={!overrideUsable}
                />
                {monthShowup?.showup_rate != null ? (
                  <p className="text-xs text-muted-foreground">
                    Usually {formatPercent(monthShowup.showup_rate * 100, 0)} in{" "}
                    {monthLabel(month)} at {hotel}
                  </p>
                ) : null}
                {overrideUsable && overrideClampedPct != null ? (
                  <>
                    {overrideWasClamped ? (
                      <p className="text-xs font-medium text-warn-ink">
                        Arrival estimate is capped at 5–100% — using{" "}
                        {formatPercent(overrideClampedPct, 1)}.
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      ≈{" "}
                      <span className="font-medium tabular-nums text-foreground">
                        {formatNumber(Math.max(0, 100 - overrideClampedPct))}
                      </span>{" "}
                      no-shows per 100 bookings
                    </p>
                  </>
                ) : (
                  <p className="text-xs font-medium text-warn-ink">
                    Enter an arrival estimate between 5% and 100%, or switch
                    this off to use the month&apos;s history.
                  </p>
                )}
              </>
            ) : null}
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={running || !hydrated || (overrideEnabled && !overrideUsable)}
          >
            {running ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {running ? "Recommending…" : "Recommend a booking limit"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── Results ──────────────────────────────────────────────── */}
      <div className="space-y-4">
        {!result && !running ? (
          <div className="rounded-xl border border-dashed bg-card p-6">
            <p className="text-sm font-medium text-foreground">
              No booking limit yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick a hotel and month, then press Recommend a booking limit.
            </p>
          </div>
        ) : null}

        {running ? (
          <>
            <Skeleton className="h-28 w-full rounded-xl" />
            <StatGridSkeleton cells={3} />
            <ChartSkeleton height={320} />
          </>
        ) : null}

        {!running && result && inputsDirty ? <StaleResultNote /> : null}
        {!running && result ? (
          <ResultWarnings warnings={result.warnings} />
        ) : null}

        {!running && result ? (
          <>
            {/* The answer */}
            <Card>
              <CardContent className="py-6">
                {result.hit_scan_bound ? (
                  <div className="flex items-start gap-3">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn-ink" />
                    <div>
                      <p className="text-[15px] font-semibold text-foreground">
                        No interior optimum within the model&apos;s search
                        limit ({formatNumber(result.B_star)} bookings).
                      </p>
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        Expected profit keeps rising with more bookings up to
                        that limit, so there is no trade-off to optimise here —
                        the hotel would need implausibly many bookings on the
                        books before turning a guest away pays off.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                  <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <div>
                      <p className="text-[13px] font-medium text-muted-foreground">
                        Accept up to
                      </p>
                      <p className="mt-1 text-[48px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                        {formatNumber(result.B_star)}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Expect about{" "}
                        {formatNumber(
                          Math.round(
                            result.B_star * (1 - result.showup_probability),
                          ),
                        )}{" "}
                        no-shows at the estimated show-up rate.
                      </p>
                    </div>
                    <div className="grid gap-x-10 gap-y-3 sm:grid-cols-3 md:text-right">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Rooms in hotel (est.)
                        </p>
                        <p className="mt-0.5 text-[17px] font-medium tabular-nums text-foreground">
                          {formatNumber(result.capacity)} rooms
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          lower-bound estimate
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Extra bookings
                        </p>
                        <p className="mt-0.5 text-[17px] font-medium tabular-nums text-primary-ink">
                          +{formatNumber(result.overbooking_level)} over
                          capacity
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Expected profit
                        </p>
                        <p className="mt-0.5 text-[17px] font-medium tabular-nums text-foreground">
                          {formatEuro(result.expected_profit)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Typical range{" "}
                          {formatEuro(result.mc.profit_ci95[0], { compact: true })}–
                          {formatEuro(result.mc.profit_ci95[1], { compact: true })}
                        </p>
                      </div>
                    </div>
                  </div>
                  <p className="mt-4 border-t pt-3 text-sm text-muted-foreground">
                    The trade-off: an empty room costs{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.adr, { decimals: 0 })}
                    </span>{" "}
                    in lost revenue; a walked guest costs about{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.walk_cost, { decimals: 0 })}
                    </span>
                    .
                  </p>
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
                sub={result.hit_scan_bound ? "At the search limit" : "At the recommended limit"}
              />
              <StatCard
                label="Walked guests to expect"
                value={formatNumber(result.expected_walks, 2)}
                sub="Per arrival night"
              />
            </StatGrid>

            <p className="text-xs text-muted-foreground">
              {result.capacity < 200 ? (
                <>
                  Capacity {formatNumber(result.capacity)} is a lower-bound
                  estimate; at 200 rooms the {result.month_name} limit would be
                  ≈
                  {formatNumber(
                    Math.round(
                      result.B_star + (200 - result.capacity),
                    ),
                  )}
                  .
                </>
              ) : (
                <>
                  Capacity {formatNumber(result.capacity)} is an estimate; the
                  source paper says both hotels have more than 200 rooms.
                </>
              )}
            </p>

            <Card>
              <CardHeader>
                <CardTitle>
                  {result.hit_scan_bound
                    ? "Profit at every booking limit (no optimum within the search limit)"
                    : "Why this limit? Profit at every booking limit"}
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    {result.hotel} · {result.month_name} · decided{" "}
                    {result.cutoff_days} days ahead
                  </span>
                </CardTitle>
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
                <p className="mt-2 text-xs text-muted-foreground">
                  Expected profit for every booking limit; the dashed line
                  marks the hotel&apos;s capacity. The vertical axis is zoomed
                  to the turning point. Checked by simulating{" "}
                  {formatNumber(result.mc.reps)} arrival nights.
                </p>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
