"use client";

import { useMemo, useState } from "react";
import { Play, RefreshCw, TriangleAlert } from "lucide-react";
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
import { HotelSelect } from "@/components/hotel-select";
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

/* Guest price sensitivity — radio cards over the exact elasticity values. */
const SENSITIVITY_CARDS = [
  { value: -0.5, name: "Low", desc: "Guests barely react to price" },
  { value: -0.8, name: "Medium", desc: "Default assumption" },
  { value: -0.95, name: "High", desc: "Price-sensitive bookers" },
];

/* Revenue target presets, in percent. */
const UPLIFT_PRESETS = [
  { value: "5", label: "+5%" },
  { value: "10", label: "+10%" },
  { value: "20", label: "+20%" },
];

export function M5Pricing({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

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
    -0.95,
    Math.min(-0.05, Number.isFinite(elasticityTyped) ? elasticityTyped : -0.8),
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
    1,
    Math.max(0.05, (Number.isFinite(upliftTyped) ? upliftTyped : 20) / 100),
  );
  const upliftClamped =
    !upliftInvalid && Math.abs(upliftPct * 100 - upliftTyped) > 1e-9;
  const targetRevpar = Number(targetRevparInput);
  const upliftRevpar =
    baselineRevpar != null && targetRevpar > baselineRevpar
      ? Math.min(1, Math.max(0.05, targetRevpar / baselineRevpar - 1))
      : null;
  const uplift =
    targetMode === "revpar" && upliftRevpar != null ? upliftRevpar : upliftPct;
  const revparTargetInvalid =
    targetMode === "revpar" &&
    (baselineRevpar == null || !(targetRevpar > baselineRevpar));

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
            <Label>Hotel</Label>
            <HotelSelect hotels={hotels} value={hotel} onChange={setHotel} className="w-full" />
          </div>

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
            <div
              role="radiogroup"
              aria-label="Guest price sensitivity"
              className="grid grid-cols-1 gap-2"
            >
              {SENSITIVITY_CARDS.map((card) => {
                const active = elasticityTyped === card.value;
                return (
                  <button
                    key={card.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setElasticityInput(String(card.value))}
                    className={cn(
                      "rounded-lg border p-2.5 text-left transition-colors",
                      active
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/60",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-foreground">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            active ? "bg-primary" : "bg-muted-foreground/30",
                          )}
                        />
                        {card.name}
                      </span>
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        {card.value}
                      </span>
                    </span>
                    <span className="mt-0.5 block pl-3.5 text-xs leading-snug text-muted-foreground">
                      {card.desc} · +10% rate → ~
                      {Math.round(Math.abs(card.value) * 10)}% fewer rooms
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="space-y-1 pt-1">
              <Label htmlFor="m5-elasticity" className="text-xs">
                Or type the exact value
                <span className="ml-1 font-normal text-muted-foreground">
                  (−0.95 to −0.05)
                </span>
              </Label>
              <Input
                id="m5-elasticity"
                type="number"
                min={-0.95}
                max={-0.05}
                step={0.05}
                inputMode="decimal"
                value={elasticityInput}
                onChange={(e) => setElasticityInput(e.target.value)}
                aria-label="Exact price sensitivity"
                aria-invalid={elasticityInvalid}
              />
              {elasticityInvalid ? (
                <p className="text-xs font-medium text-warn-ink">
                  Enter a negative value between −0.95 and −0.05.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  At {elasticity.toFixed(2)}, a 10% rate rise cuts demand by
                  about {Math.round(Math.abs(elasticity) * 10)}%.
                  {elasticityClamped
                    ? " The value is capped to the UI range."
                    : ""}
                </p>
              )}
            </div>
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
                    min={5}
                    max={100}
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
              <p className="text-xs leading-relaxed text-muted-foreground">
                {monthLabel(month)} baseline:{" "}
                <span className="font-medium tabular-nums text-foreground">
                  €{baselineRevpar.toFixed(2)}
                </span>{" "}
                RevPAR
                {!result && monthRow.avg_occ_pct != null && monthRow.avg_adr != null ? (
                  <>
                    {" "}
                    ({formatPercent(monthRow.avg_occ_pct)} ×{" "}
                    {formatEuro(monthRow.avg_adr, { decimals: 2 })})
                  </>
                ) : null}
                .
                {!result ? (
                  <>
                    {" "}
                    Target:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      €{(baselineRevpar * (1 + uplift)).toFixed(2)}
                    </span>
                    .
                  </>
                ) : null}
              </p>
            ) : null}
            {targetMode === "pct" && upliftInvalid ? (
              <p className="text-xs font-medium text-warn-ink">
                Enter a target between +5% and +100%.
              </p>
            ) : null}
            {targetMode === "pct" && upliftClamped ? (
              <p className="text-xs font-medium text-warn-ink">
                Revenue target is capped at +5% to +100% — running +
                {Math.round(uplift * 100)}%.
              </p>
            ) : null}
            {revparTargetInvalid ? (
              <p className="text-xs font-medium text-warn-ink">
                {baselineRevpar != null
                  ? `The target must be above the ${monthLabel(month)} baseline (€${baselineRevpar.toFixed(2)}).`
                  : "The baseline is still loading — try again in a moment."}
              </p>
            ) : null}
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
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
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
                  <div className="grid gap-x-10 gap-y-3 sm:grid-cols-2 md:text-right">
                    <div>
                      <p className="text-xs text-muted-foreground">ADR increase</p>
                      <p
                        className={cn(
                          "mt-0.5 text-[17px] font-medium tabular-nums",
                          result.adr_increase_pct >= 0
                            ? "text-up-ink"
                            : "text-down-ink",
                        )}
                      >
                        {result.adr_increase_pct >= 0 ? "+" : ""}
                        {result.adr_increase_pct.toFixed(1)}%
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        from baseline {formatEuro(result.baseline.ADR_0, { decimals: 2 })}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Implied occupancy
                      </p>
                      <p className="mt-0.5 text-[17px] font-medium tabular-nums text-foreground">
                        {formatPercent(result.occupancy_at_required_adr * 100)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        baseline {formatPercent(result.baseline.occ_0 * 100, 1)}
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
                <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                  The baseline is the {result.month_name} month-of-year average;
                  the curves below show how the answer moves with each
                  assumption.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>What the rate depends on</CardTitle>
              </CardHeader>
              <CardContent>
                <M5TornadoChart tornado={result.tornado} />
                <p className="mt-2 text-xs text-muted-foreground">
                  How far the required rate moves when each assumption shifts
                  ±20% around its baseline.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Try other assumptions</CardTitle>
              </CardHeader>
              <CardContent>
                <M5SensitivityChart
                  sensitivity={result.sensitivity}
                  base={result.required_adr}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Required rate as each assumption moves from −20% to +20%; the
                  vertical scale is logarithmic so large shifts stay readable.
                </p>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
