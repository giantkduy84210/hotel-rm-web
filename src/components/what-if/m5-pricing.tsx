"use client";

import { useMemo, useState } from "react";
import { Play, RefreshCw, TriangleAlert } from "lucide-react";
import { fetchMonthlySummary, runM5 } from "@/lib/api";
import type {
  Hotel,
  M5Params,
  M5ReachableResult,
  M5TornadoRow,
  M5UnreachableResult,
} from "@/lib/types";
import { formatEuro, formatPercent } from "@/lib/format";
import { MONTHS, monthLabel } from "@/lib/months";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { StaleResultNote } from "@/components/stale-result-note";
import { ChartSkeleton } from "@/components/loading";
import { M5TornadoChart } from "@/components/charts/m5-tornado-chart";
import { M5SensitivityChart } from "@/components/charts/m5-sensitivity-chart";
import { ToggleGroup } from "@/components/olap/toggle-group";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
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

const TORNADO_LABELS: Record<string, string> = {
  "elasticity e": "Guest price sensitivity",
  "occupancy occ_0": "Today's occupancy",
  "baseline ADR_0": "Today's average rate",
  target: "Revenue target",
};

const TORNADO_PARAMS: {
  parameter: string;
  key: keyof M5ReachableResult["sensitivity"];
}[] = [
  { parameter: "elasticity e", key: "elasticity" },
  { parameter: "occupancy occ_0", key: "occupancy" },
  { parameter: "baseline ADR_0", key: "baseline_adr" },
  { parameter: "target", key: "target" },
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
  const [shockPct, setShockPct] = useState(20);

  const [lastRun, setLastRun] = useState<M5ReachableResult | null>(null);
  // The latest "can't reach this target" answer (reachable: false). It is
  // kept separately from lastRun so the previous successful result stays
  // rendered — the notice explains why the new target failed instead of
  // wiping the page to the empty state.
  const [lastBlocked, setLastBlocked] = useState<M5UnreachableResult | null>(
    null,
  );
  const [lastRunParams, setLastRunParams] = useState<M5Params | null>(null);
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
  const baselineRevenuePreview =
    baselineRevpar != null && hotelCapacity != null
      ? baselineRevpar * hotelCapacity * previewNights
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

  const tornadoRows = useMemo<M5TornadoRow[]>(() => {
    if (!result) return [];
    return TORNADO_PARAMS.map(({ parameter, key }) => {
      const points = result.sensitivity[key];
      const valueAt = (pct: number) => {
        const point = points.find((p) => p.pct === pct);
        return point?.in_bracket ? (point.adr ?? null) : null;
      };
      return {
        parameter,
        base: result.required_adr,
        low: valueAt(-shockPct),
        high: valueAt(shockPct),
      };
    });
  }, [result, shockPct]);

  const tornadoSummary = useMemo(() => {
    const rows = tornadoRows;
    if (rows.length === 0) return null;
    const span = (row: (typeof rows)[number]) =>
      Math.abs((row.high ?? row.base) - (row.low ?? row.base));
    const widest = rows.reduce((a, b) => (span(b) > span(a) ? b : a));
    const values = [widest.low, widest.high].filter(
      (value): value is number => value != null,
    );
    return {
      label: TORNADO_LABELS[widest.parameter] ?? widest.parameter,
      min: values.length ? Math.min(...values) : null,
      max: values.length ? Math.max(...values) : null,
    };
  }, [tornadoRows]);

  const tornadoMissing = useMemo(() => {
    return tornadoRows.flatMap((row) => {
      const sides = [
        row.low == null ? `−${shockPct}%` : null,
        row.high == null ? `+${shockPct}%` : null,
      ].filter((side): side is string => side != null);
      if (sides.length === 0) return [];
      return [
        `${TORNADO_LABELS[row.parameter] ?? row.parameter} (${sides.join(" / ")})`,
      ];
    });
  }, [tornadoRows, shockPct]);

  const sensitivityRange = useMemo(() => {
    if (!result) return null;
    const values = Object.values(result.sensitivity)
      .flat()
      .map((point) => point.adr)
      .filter((value): value is number => value != null);
    if (values.length === 0) return null;
    return { min: Math.min(...values), max: Math.max(...values) };
  }, [result]);

  const currentParams = useMemo<M5Params>(
    () => ({ hotel, month, elasticity, target_uplift: uplift }),
    [hotel, month, elasticity, uplift],
  );
  const inputsDirty =
    lastRunParams != null &&
    JSON.stringify(lastRunParams) !== JSON.stringify(currentParams);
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

  const run = () => {
    setRunning(true);
    setError(null);
    const params = currentParams;
    runM5(params)
      .then((data) => {
        if (data.reachable) {
          setLastRun(data);
          setLastRunParams(params);
          setLastBlocked(null);
          setLastBlockedParams(null);
        } else {
          // unreachable target: show the plain-language reason, keep the
          // previous result on the page
          setLastBlocked(data);
          setLastBlockedParams(params);
        }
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
          <CardTitle>Pricing setup</CardTitle>
          <CardDescription>
            What rate do we need to hit our revenue target?
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="m5-month">Month</Label>
            <Select
              value={String(month)}
              items={Object.fromEntries(MONTHS.map((m) => [String(m.value), m.label]))}
              onValueChange={(v) => {
                if (v != null) setMonth(Number(v));
              }}
            >
              <SelectTrigger
                id="m5-month"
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
          </div>

          <div className="space-y-2 border-t pt-5">
            <Label className="flex items-center gap-1.5">
              Guest price sensitivity
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium leading-none text-muted-foreground"
                        aria-label="What price sensitivity means"
                      >
                        i
                      </button>
                    }
                  />
                  <TooltipContent
                    side="top"
                    className="max-w-[240px] text-xs leading-relaxed"
                  >
                    How much demand falls when the rate rises — the % change in
                    rooms sold for a 1% change in rate. It is an assumption:
                    this dataset has no price variation to estimate it.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <div className="flex items-center gap-2">
              <div
                role="radiogroup"
                aria-label="Guest price sensitivity preset"
                className="inline-flex h-9 min-w-0 flex-1 items-stretch rounded-lg bg-muted p-0.5"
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
                className="h-9 w-20 shrink-0 text-right"
              />
            </div>
            {elasticityInvalid ? (
              <p className="text-xs font-medium text-warn-ink">
                Enter a negative value between −0.99 and −0.01.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                +1% rate → −{Number(Math.abs(elasticity).toFixed(2))}% rooms.
                {elasticityClamped ? " Value capped to −0.99…−0.01." : ""}
              </p>
            )}
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <Label>Revenue target</Label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              RevPAR (revenue per available room) relative to the{" "}
              {monthLabel(month)} baseline.
            </p>
            <ToggleGroup
              ariaLabel="Target mode"
              options={[
                { value: "pct", label: "Raise by %" },
                { value: "revpar", label: "Target RevPAR €" },
              ]}
              value={targetMode}
              onChange={switchTargetMode}
              className="w-full"
            />
            {targetMode === "pct" ? (
              <>
                <ToggleGroup
                  ariaLabel="Revenue target"
                  options={UPLIFT_PRESETS}
                  value={
                    Number.isFinite(Number(upliftInput))
                      ? String(Number(upliftInput))
                      : ""
                  }
                  onChange={(v) => setUpliftInput(v)}
                  className="w-full"
                />
                <div className="flex items-center gap-2">
                  <AdornedInput
                    adornment="%"
                    side="right"
                    type="number"
                    min={1}
                    max={200}
                    step={5}
                    inputMode="decimal"
                    className="w-24"
                    value={upliftInput}
                    onChange={(e) => setUpliftInput(e.target.value)}
                    aria-label="Custom revenue target, in percent"
                    aria-invalid={upliftInvalid}
                  />
                  <span className="text-xs text-muted-foreground">
                    custom raise
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <AdornedInput
                  adornment="€"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="decimal"
                  className="w-28"
                  value={targetRevparInput}
                  onChange={(e) => setTargetRevparInput(e.target.value)}
                  aria-label="Target RevPAR in euro"
                  aria-invalid={revparTargetInvalid}
                />
                <span className="text-xs text-muted-foreground">
                  per available room
                </span>
              </div>
            )}
            {baselineRevpar != null && monthRow ? (
              <div className="rounded-lg border bg-muted/30 p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    {monthLabel(month)} baseline
                  </span>
                  <span className="text-[15px] font-semibold tabular-nums text-foreground">
                    {formatEuro(baselineRevpar, { decimals: 2 })}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-3">
                  <span className="text-xs text-muted-foreground">Target</span>
                  <span className="text-[15px] font-semibold tabular-nums text-primary-ink">
                    {formatEuro(baselineRevpar * (1 + uplift), {
                      decimals: 2,
                    })}
                  </span>
                </div>
                <div className="mt-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-xs text-muted-foreground">
                      Target revenue
                    </span>
                    <span
                      className="text-[15px] font-semibold tabular-nums text-foreground"
                      title={`Target RevPAR × ${hotelCapacity ?? "—"} rooms × ${previewNights} nights; baseline ${
                        baselineRevenuePreview != null
                          ? formatEuro(baselineRevenuePreview, { compact: true })
                          : "—"
                      }`}
                    >
                      {targetRevenuePreview != null
                        ? formatEuro(targetRevenuePreview)
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
            {targetMode === "pct" && upliftInvalid ? (
              <p className="text-xs font-medium text-warn-ink">
                Enter a target between +1% and +200%.
              </p>
            ) : null}
            {targetMode === "pct" && upliftClamped ? (
              <p className="text-xs font-medium text-warn-ink">
                Revenue target is capped at +1% to +200% — running +
                {Math.round(uplift * 100)}%.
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
                The target is capped at +200% over baseline (€
                {(baselineRevpar * 3).toFixed(2)}).
              </p>
            ) : null}
          </div>

          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs font-semibold text-foreground">Baseline</p>
            <dl className="mt-2.5 space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">Baseline occupancy</dt>
                <dd className="text-[13px] font-semibold tabular-nums text-foreground">
                  {monthRow?.avg_occ_pct != null
                    ? formatPercent(monthRow.avg_occ_pct, 1)
                    : "—"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">Baseline ADR</dt>
                <dd className="text-[13px] font-semibold tabular-nums text-foreground">
                  {monthRow?.avg_adr != null
                    ? formatEuro(monthRow.avg_adr, { decimals: 2 })
                    : "—"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">Baseline RevPAR</dt>
                <dd className="text-[13px] font-semibold tabular-nums text-foreground">
                  {baselineRevpar != null
                    ? formatEuro(baselineRevpar, { decimals: 2 })
                    : "—"}
                </dd>
              </div>
            </dl>
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={
              running ||
              !hydrated ||
              elasticityInvalid ||
              revparTargetInvalid ||
              (targetMode === "pct" && upliftInvalid)
            }
          >
            {running ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {running ? "Finding the rate…" : "Find the rate we need"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── Results ──────────────────────────────────────────────── */}
      <div className="space-y-4">
        {!running && result && inputsDirty ? <StaleResultNote /> : null}
        {!running && result ? (
          <ResultWarnings warnings={result.warnings} />
        ) : null}

        {!running && blocked && !blockedDirty ? (
          <>
            <Alert className="border-warn/40 bg-warn/[0.04]">
              <TriangleAlert className="text-warn-ink" />
              <AlertTitle className="text-foreground">
                This target can&apos;t be reached
              </AlertTitle>
              <AlertDescription className="text-muted-foreground">
                {blocked.message}
                {result
                  ? " Your previous result is still shown below."
                  : " Try a lower target or a lower guest price sensitivity, then run again."}
              </AlertDescription>
            </Alert>
            <ResultWarnings warnings={blocked.warnings} />
          </>
        ) : null}

        {!result && !running ? (
          <div className="rounded-xl border border-dashed bg-card p-6">
            <p className="text-sm font-medium text-foreground">
              No result yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a month, guest price sensitivity and a revenue target,
              then press Find the rate we need.
            </p>
          </div>
        ) : null}

        {running ? (
          <>
            <Skeleton className="h-28 w-full rounded-xl" />
            <ChartSkeleton height={300} />
            <ChartSkeleton height={300} />
          </>
        ) : null}

        {!running && result ? (
          <>
            {/* The answer */}
            <Card>
              <CardContent className="py-6">
                <div className="space-y-5">
                  <div>
                    <p className="text-[13px] font-medium text-muted-foreground">
                      Required nightly ADR
                    </p>
                    <p className="mt-1 text-[48px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                      {formatEuro(result.required_adr, { decimals: 2 })}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      to reach the target RevPAR of{" "}
                      <span className="font-medium tabular-nums text-foreground">
                        {formatEuro(result.target_revpar, { decimals: 2 })}
                      </span>{" "}
                      in {result.month_name}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border bg-muted/30 p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        ADR increase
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
                        from baseline{" "}
                        {formatEuro(result.baseline.ADR_0, { decimals: 2 })}
                      </p>
                    </div>
                    <div className="rounded-lg border bg-muted/30 p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Implied occupancy
                      </p>
                      <p className="mt-1 text-[22px] font-semibold tabular-nums text-foreground">
                        {formatPercent(
                          result.occupancy_at_required_adr * 100,
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        baseline{" "}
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
                        baseline{" "}
                        {baselineRevenue != null
                          ? formatEuro(baselineRevenue, { compact: true })
                          : "—"}
                      </p>
                    </div>
                  </div>
                </div>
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
                <CardTitle>What the rate depends on</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  {tornadoSummary ? (
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        Largest swing:{" "}
                        <span className="font-medium text-foreground">
                          {tornadoSummary.label}
                        </span>
                      </span>
                      <span className="tabular-nums">
                        {tornadoSummary.min != null &&
                        tornadoSummary.max != null
                          ? `${formatEuro(tornadoSummary.min, {
                              decimals: 2,
                            })}–${formatEuro(tornadoSummary.max, {
                              decimals: 2,
                            })} at ±${shockPct}%`
                          : `not reachable at ±${shockPct}%`}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap text-[11px] text-muted-foreground">
                      Shock
                    </span>
                    <div className="w-28 shrink-0">
                      <Slider
                        value={[shockPct]}
                        min={1}
                        max={20}
                        step={1}
                        onValueChange={(v: number | readonly number[]) =>
                          setShockPct(typeof v === "number" ? v : Number(v[0]))
                        }
                        className="w-full"
                        aria-label="Assumption shock size"
                      />
                    </div>
                    <span className="w-9 text-right text-xs font-medium tabular-nums text-foreground">
                      ±{shockPct}%
                    </span>
                  </div>
                </div>
                <M5TornadoChart tornado={tornadoRows} shockPct={shockPct} />
                {tornadoMissing.length > 0 ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                    Not shown: {tornadoMissing.join("; ")} — at this shock the
                    required rate falls outside the model&apos;s economic
                    bracket (no meaningful finite answer).
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Try other assumptions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Base{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.required_adr, { decimals: 2 })}
                    </span>
                  </span>
                  {sensitivityRange ? (
                    <span className="tabular-nums">
                      across ±20%:{" "}
                      <span className="font-medium text-foreground">
                        {formatEuro(sensitivityRange.min, { decimals: 0 })}–
                        {formatEuro(sensitivityRange.max, { decimals: 0 })}
                      </span>
                    </span>
                  ) : null}
                </div>
                <M5SensitivityChart
                  sensitivity={result.sensitivity}
                  base={result.required_adr}
                  shockPct={shockPct}
                />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
