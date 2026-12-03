"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { fetchMonthlySummary, runM5 } from "@/lib/api";
import type {
  Hotel,
  M5Params,
  M5ReachableResult,
  M5UnreachableResult,
} from "@/lib/types";
import { formatEuro, formatPercent } from "@/lib/format";
import { MONTHS, monthLabel } from "@/lib/months";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { ChartSkeleton } from "@/components/loading";
import { M5SensitivityChart } from "@/components/charts/m5-sensitivity-chart";
import { ToggleGroup } from "@/components/olap/toggle-group";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { cn } from "cn";

/* Guest price sensitivity — compact presets; the exact value sits beside them. */
const SENSITIVITY_PRESETS = [
  { value: -0.5, label: "Low" },
  { value: -0.8, label: "Medium" },
  { value: -0.95, label: "High" },
];

/* Revenue target presets, in percent. */
const UPLIFT_PRESETS = [
  { value: "5", label: "+5%" },
  { value: "10", label: "+10%" },
  { value: "20", label: "+20%" },
];

/** Days in the month for a representative non-leap year (2017). */
function daysInMonth(month: number): number {
  return new Date(2017, month, 0).getDate();
}

export function M5Pricing({ hotels }: { hotels: Hotel[] }) {
  const { hotel, hydrated } = useSelectedHotel();

  const [month, setMonth] = useState(1);
  const [elasticityInput, setElasticityInput] = useState("-0.8");
  const [upliftInput, setUpliftInput] = useState("20");
  const [targetMode, setTargetMode] = useState<"pct" | "revpar">("pct");
  const [targetRevparInput, setTargetRevparInput] = useState("");

  const [lastRun, setLastRun] = useState<M5ReachableResult | null>(null);
  // The latest "can't reach this target" answer (reachable: false). It is
  // kept separately from lastRun so the previous successful result stays
  // rendered — the notice explains why the new target failed instead of
  // wiping the page to the empty state.
  const [lastBlocked, setLastBlocked] = useState<M5UnreachableResult | null>(
    null,
  );
  const [, setLastRunParams] = useState<M5Params | null>(null);
  const [lastBlockedParams, setLastBlockedParams] = useState<M5Params | null>(
    null,
  );

  // Keep the old result visible when an input changes, but mark it stale.
  const result = lastRun;
  const blocked = lastBlocked;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Free-form inputs: presets write them, runs clamp them to the same
     bounds the old sliders enforced. Out-of-range values are clamped with a
     visible note; blank or positive sensitivity blocks the run instead of
     silently falling back to a default. */
  const elasticityTyped = Number(elasticityInput);
  const elasticityInvalid =
    elasticityInput.trim() === "" ||
    !Number.isFinite(elasticityTyped) ||
    elasticityTyped >= 0;
  const elasticity = Math.max(
    -0.99,
    Math.min(-0.01, Number.isFinite(elasticityTyped) ? elasticityTyped : -0.8),
  );
  const elasticityClamped =
    !elasticityInvalid && elasticity !== elasticityTyped;

  /* Live context — fetched once per hotel, read for the selected month. */
  const monthly = useAnalytic(hotel, hydrated, fetchMonthlySummary);
  const monthRow = monthly.data?.rows.find((r) => r.month === month) ?? null;
  const baselineRevpar = monthRow
    ? (monthRow.revpar ??
      (monthRow.avg_occ_pct != null && monthRow.avg_adr != null
        ? (monthRow.avg_occ_pct / 100) * monthRow.avg_adr
        : null))
    : null;

  /* Target: either a +% on the baseline RevPAR, or the target RevPAR itself. */
  const upliftTyped = Number(upliftInput);
  const upliftInvalid =
    upliftInput.trim() === "" || !Number.isFinite(upliftTyped);
  const upliftPct = Math.min(
    2,
    Math.max(0.01, (Number.isFinite(upliftTyped) ? upliftTyped : 20) / 100),
  );
  const upliftClamped =
    !upliftInvalid && Math.abs(upliftPct * 100 - upliftTyped) > 1e-9;
  const targetRevpar = Number(targetRevparInput);
  const upliftRevparRaw =
    baselineRevpar != null && targetRevpar > baselineRevpar
      ? targetRevpar / baselineRevpar - 1
      : null;
  const upliftRevpar =
    upliftRevparRaw != null && upliftRevparRaw >= 0.01 && upliftRevparRaw <= 2
      ? upliftRevparRaw
      : null;
  const uplift =
    targetMode === "revpar" && upliftRevpar != null ? upliftRevpar : upliftPct;
  const revparTargetInvalid =
    targetMode === "revpar" && upliftRevpar == null;
  const revparTargetTooHigh =
    targetMode === "revpar" &&
    baselineRevpar != null &&
    targetRevpar > baselineRevpar * 3;

  const hotelCapacity =
    hotels.find((h) => h.code === hotel)?.capacity ?? null;
  const previewNights = daysInMonth(month);
  const targetRevenuePreview =
    baselineRevpar != null && hotelCapacity != null
      ? baselineRevpar * (1 + uplift) * hotelCapacity * previewNights
      : null;
  const resultCapacity = result
    ? (hotels.find((h) => h.code === result.hotel)?.capacity ?? null)
    : null;
  const resultNights = result ? daysInMonth(result.month) : null;
  const targetRevenue =
    result && resultCapacity != null && resultNights != null
      ? result.target_revpar * resultCapacity * resultNights
      : null;
  const baselineRevenue =
    result && resultCapacity != null && resultNights != null
      ? result.baseline.RevPAR_0 * resultCapacity * resultNights
      : null;

  const currentParams = useMemo<M5Params>(
    () => ({ hotel, month, elasticity, target_uplift: uplift }),
    [hotel, month, elasticity, uplift],
  );
  const blockedDirty =
    lastBlockedParams != null &&
    JSON.stringify(lastBlockedParams) !== JSON.stringify(currentParams);

  const switchTargetMode = (mode: string) => {
    if (mode === targetMode) return;
    if (mode === "revpar" && baselineRevpar != null) {
      setTargetRevparInput((baselineRevpar * (1 + uplift)).toFixed(2));
    } else if (mode === "pct") {
      setUpliftInput(String(Math.round(uplift * 100)));
    }
    setTargetMode(mode === "revpar" ? "revpar" : "pct");
  };

  const requestId = useRef(0);
  const run = () => {
    setRunning(true);
    setError(null);
    const mine = ++requestId.current;
    const params = currentParams;
    runM5(params)
      .then((data) => {
        if (mine !== requestId.current) return;
        if (data.reachable) {
          setLastRun(data);
          setLastRunParams(params);
          setLastBlocked(null);
          setLastBlockedParams(null);
        } else {
          // unreachable target: show only the reason; an older result belongs
          // to different inputs and would read as the answer to this one
          setLastRun(null);
          setLastRunParams(null);
          setLastBlocked(data);
          setLastBlockedParams(params);
        }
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

  const canRun =
    hydrated &&
    !elasticityInvalid &&
    !revparTargetInvalid &&
    !(targetMode === "pct" && upliftInvalid);
  useEffect(() => {
    if (!canRun) return;
    const timer = setTimeout(run, 600);
    return () => clearTimeout(timer);
    // run only reads currentParams
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRun, currentParams]);

  const fact = (label: string, value: string, strong = false) => (
    <div className="flex items-baseline justify-between gap-3 rounded-md border bg-background px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <b className={cn("text-[13px] font-semibold tabular-nums", strong ? "text-primary-ink" : "text-foreground")}>{value}</b>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* ── The question ───────────────────────────────────────── */}
      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[0.8fr_1.1fr_1.3fr]">
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <Label htmlFor="m5-month" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Month</Label>
              <Select
                value={String(month)}
                items={Object.fromEntries(MONTHS.map((m) => [String(m.value), m.label]))}
                onValueChange={(v) => {
                  if (v != null) setMonth(Number(v));
                }}
              >
                <SelectTrigger id="m5-month" className="h-10 w-full bg-background font-medium" aria-label="Month">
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
                Guest price sensitivity
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium normal-case leading-none text-muted-foreground"
                          aria-label="What price sensitivity means"
                        >
                          i
                        </button>
                      }
                    />
                    <TooltipContent side="top" className="max-w-[260px] text-xs normal-case leading-relaxed">
                      How much demand falls when the rate rises — the % change in rooms sold for a 1% change in rate. It is an assumption: this dataset has no price variation to estimate it.
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </Label>
              <div className="flex items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Guest price sensitivity preset"
                  className="inline-flex h-9 min-w-0 flex-1 items-stretch rounded-lg bg-background p-0.5"
                >
                  {SENSITIVITY_PRESETS.map((preset) => {
                    const active = elasticityTyped === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setElasticityInput(String(preset.value))}
                        className={cn(
                          "h-full flex-1 whitespace-nowrap rounded-md px-1.5 text-[12px] font-medium transition-colors",
                          active
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <Input
                  id="m5-elasticity"
                  type="number"
                  min={-0.99}
                  max={-0.01}
                  step={0.01}
                  inputMode="decimal"
                  value={elasticityInput}
                  onChange={(e) => setElasticityInput(e.target.value)}
                  aria-label="Exact price sensitivity"
                  aria-invalid={elasticityInvalid}
                  className="h-9 w-20 shrink-0 bg-background text-right font-semibold"
                />
              </div>
              {elasticityInvalid ? (
                <p className="text-xs font-medium text-warn-ink">
                  Enter a negative value between −0.99 and −0.01.
                </p>
              ) : (
                <p className="mt-auto rounded-md border bg-background px-3 py-2 text-[13px] text-foreground">
                  +1% rate → <b className="font-semibold tabular-nums">−{Number(Math.abs(elasticity).toFixed(2))}%</b> rooms
                  {elasticityClamped ? " · capped to −0.99…−0.01" : ""}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Revenue target <span className="normal-case tracking-normal">· per available room (RevPAR)</span></Label>
              </div>
              <ToggleGroup
                ariaLabel="Target mode"
                options={[
                  { value: "pct", label: "Raise by %" },
                  { value: "revpar", label: "Target RevPAR €" },
                ]}
                value={targetMode}
                onChange={switchTargetMode}
                className="w-full bg-background"
              />
              {targetMode === "pct" ? (
                <div className="flex items-center gap-2">
                  <ToggleGroup
                    ariaLabel="Revenue target"
                    options={UPLIFT_PRESETS}
                    value={Number.isFinite(Number(upliftInput)) ? String(Number(upliftInput)) : ""}
                    onChange={(v) => setUpliftInput(v)}
                    className="min-w-0 flex-1 bg-background"
                  />
                  <AdornedInput
                    adornment="%"
                    side="right"
                    type="number"
                    min={1}
                    max={200}
                    step={5}
                    inputMode="decimal"
                    className="w-24 shrink-0 [&_input]:h-9 [&_input]:bg-background [&_input]:font-semibold"
                    value={upliftInput}
                    onChange={(e) => setUpliftInput(e.target.value)}
                    aria-label="Custom revenue target, in percent"
                    aria-invalid={upliftInvalid}
                  />
                </div>
              ) : (
                <AdornedInput
                  adornment="€"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="decimal"
                  className="[&_input]:h-9 [&_input]:bg-background [&_input]:font-semibold"
                  value={targetRevparInput}
                  onChange={(e) => setTargetRevparInput(e.target.value)}
                  aria-label="Target RevPAR in euro"
                  aria-invalid={revparTargetInvalid}
                />
              )}
              {targetMode === "pct" && upliftInvalid ? (
                <p className="text-xs font-medium text-warn-ink">Enter a target between +1% and +200%.</p>
              ) : null}
              {targetMode === "pct" && upliftClamped ? (
                <p className="text-xs font-medium text-warn-ink">
                  Capped at +1% to +200% — running +{Math.round(uplift * 100)}%.
                </p>
              ) : null}
              {revparTargetInvalid && !revparTargetTooHigh ? (
                <p className="text-xs font-medium text-warn-ink">
                  {baselineRevpar != null
                    ? `The target must be at least +1% above the ${monthLabel(month)} baseline (€${baselineRevpar.toFixed(2)}).`
                    : "The baseline is still loading — try again in a moment."}
                </p>
              ) : null}
              {revparTargetTooHigh && baselineRevpar != null ? (
                <p className="text-xs font-medium text-warn-ink">
                  The target is capped at +200% over baseline (€{(baselineRevpar * 3).toFixed(2)}).
                </p>
              ) : null}
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {fact(`Typical ${monthLabel(month)} occupancy`, monthRow?.avg_occ_pct != null ? formatPercent(monthRow.avg_occ_pct, 1) : "—")}
            {fact("Average rate", monthRow?.avg_adr != null ? formatEuro(monthRow.avg_adr, { decimals: 2 }) : "—")}
            {fact("Per room now", baselineRevpar != null ? formatEuro(baselineRevpar, { decimals: 2 }) : "—")}
            {fact("Per room target", baselineRevpar != null ? formatEuro(baselineRevpar * (1 + uplift), { decimals: 2 }) : "—", true)}
            {fact("Month revenue at target", targetRevenuePreview != null ? formatEuro(targetRevenuePreview) : "—")}
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── The answer ──────────────────────────────────────────── */}
      <div className={cn("space-y-4 transition-opacity duration-300", running && result && "opacity-60")}>
        {result ? <ResultWarnings warnings={result.warnings} /> : null}

        {blocked && !blockedDirty ? (
          <>
            <Alert className="border-warn/40 bg-warn/[0.04]">
              <TriangleAlert className="text-warn-ink" />
              <AlertTitle className="text-foreground">
                This target can&apos;t be reached
              </AlertTitle>
              <AlertDescription className="text-muted-foreground">
                {blocked.message}
              </AlertDescription>
            </Alert>
            <ResultWarnings warnings={blocked.warnings} />
          </>
        ) : null}

        {running && !result && !blocked ? (
          <>
            <Skeleton className="h-28 w-full rounded-xl" />
            <ChartSkeleton height={300} />
            <ChartSkeleton height={300} />
          </>
        ) : null}

        {result ? (
          <>
            {/* The answer */}
            <Card>
              <CardContent>
                <div className="space-y-5">
                  <div>
                    <p className="text-[13px] font-medium text-muted-foreground">
                      Rate needed per night
                    </p>
                    <p className="mt-1 text-[48px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                      {formatEuro(result.required_adr, { decimals: 2 })}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      on average, to earn{" "}
                      <span className="font-medium tabular-nums text-foreground">
                        {formatEuro(result.target_revpar, { decimals: 2 })}
                      </span>{" "}
                      per available room in {result.month_name}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border bg-muted/30 p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Rate change
                      </p>
                      <p
                        className={cn(
                          "mt-1 text-[22px] font-semibold tabular-nums",
                          result.adr_increase_pct >= 0
                            ? "text-up-ink"
                            : "text-down-ink",
                        )}
                      >
                        {result.adr_increase_pct >= 0 ? "+" : ""}
                        {result.adr_increase_pct.toFixed(1)}%
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        from{" "}
                        {formatEuro(result.baseline.ADR_0, { decimals: 2 })}
                      </p>
                    </div>
                    <div className="rounded-lg border bg-muted/30 p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Occupancy then
                      </p>
                      <p className="mt-1 text-[22px] font-semibold tabular-nums text-foreground">
                        {formatPercent(
                          result.occupancy_at_required_adr * 100,
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        now{" "}
                        {formatPercent(result.baseline.occ_0 * 100, 1)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-primary/20 bg-primary/[0.06] p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Target revenue
                      </p>
                      <p className="mt-1 text-[22px] font-semibold tabular-nums text-primary-ink">
                        {targetRevenue != null
                          ? formatEuro(targetRevenue)
                          : "—"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        now{" "}
                        {baselineRevenue != null
                          ? formatEuro(baselineRevenue, { compact: true })
                          : "—"}
                      </p>
                    </div>
                  </div>
                </div>
                {result.adr_increase_pct > 50 && result.occupancy_at_required_adr <= 1 ? (
                  <p className="mt-4 flex items-start gap-2 border-t pt-3 text-sm font-medium text-warn-ink">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    This needs the rate to rise {result.adr_increase_pct.toFixed(0)}%.
                    At this price sensitivity, raising the rate loses a lot of
                    guests, so try a smaller target.
                  </p>
                ) : null}
                {result.occupancy_at_required_adr > 1 ? (
                  <p className="mt-4 flex items-start gap-2 border-t pt-3 text-sm font-medium text-warn-ink">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    This target needs{" "}
                    {formatPercent(result.occupancy_at_required_adr * 100, 0)}{" "}
                    occupancy — it can&apos;t be reached by rate alone. Lower
                    the target.
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>If the assumptions are off</CardTitle>
                <CardDescription>
                  How the rate needed moves when each input is 20% higher or
                  lower.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <M5SensitivityChart
                  sensitivity={result.sensitivity}
                  base={result.required_adr}
                />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
