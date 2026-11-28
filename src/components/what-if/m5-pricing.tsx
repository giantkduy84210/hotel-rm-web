"use client";

import { useState } from "react";
import { ChevronDown, Play, RefreshCw, TriangleAlert } from "lucide-react";
import { runM5 } from "@/lib/api";
import type { Hotel, M5ReachableResult, M5UnreachableResult } from "@/lib/types";
import { formatEuro, formatPercent } from "@/lib/format";
import { SEASONS, seasonBenchmark, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { AdornedInput } from "@/components/adorned-input";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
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
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/* Radio cards — warehouse season calendar plus the typical arrivals rate. */
const SEASON_CARDS: { value: Season; name: string }[] = SEASONS.map((s) => {
  const periods: Record<Season, string> = {
    High: "High · Jun–Aug",
    Shoulder: "Shoulder · Mar–May, Sep–Oct",
    Low: "Low · Nov–Feb",
  };
  return { value: s, name: periods[s] };
});

/* Guest price sensitivity — radio cards over the exact elasticity values. */
const SENSITIVITY_CARDS = [
  { value: -0.5, name: "Low", desc: "Guests barely react to price" },
  { value: -0.8, name: "Medium", desc: "Normal mixed demand" },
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

  const [season, setSeason] = useState<Season>("Low");
  const [elasticityInput, setElasticityInput] = useState("-0.8");
  const [upliftInput, setUpliftInput] = useState("20");
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [lastRun, setLastRun] = useState<M5ReachableResult | null>(null);
  // The latest "can't reach this target" answer (reachable: false). It is
  // kept separately from lastRun so the previous successful result stays
  // rendered — the notice explains why the new target failed instead of
  // wiping the page to the empty state.
  const [lastBlocked, setLastBlocked] = useState<M5UnreachableResult | null>(
    null,
  );

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const blocked = lastBlocked && lastBlocked.hotel === hotel ? lastBlocked : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Free-form inputs: presets write them, runs clamp them to the same
     bounds the old sliders enforced. */
  const elasticity = Math.max(
    -0.95,
    Math.min(-0.05, Number(elasticityInput) || -0.8),
  );
  const uplift = Math.min(1, Math.max(0.05, (Number(upliftInput) || 20) / 100));
  const elasticityExact = Number(elasticityInput);

  const run = () => {
    setRunning(true);
    setError(null);
    runM5({ hotel, season, elasticity, target_uplift: uplift })
      .then((data) => {
        if (data.reachable) {
          setLastRun(data);
          setLastBlocked(null);
        } else {
          // unreachable target: show the plain-language reason, keep the
          // previous result on the page
          setLastBlocked(data);
        }
        setRunning(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Model run failed.");
        setLastRun(null);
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
            <Label>Season</Label>
            <div className="grid grid-cols-1 gap-2">
              {SEASON_CARDS.map((card) => {
                const active = season === card.value;
                const bm = seasonBenchmark(hotel, card.value);
                return (
                  <button
                    key={card.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSeason(card.value)}
                    className={cn(
                      "rounded-lg border p-2.5 text-left transition-colors",
                      active
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/60",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          active ? "bg-primary" : "bg-muted-foreground/30",
                        )}
                      />
                      {card.name}
                    </span>
                    {bm ? (
                      <span className="mt-0.5 block pl-3.5 text-xs leading-snug text-muted-foreground">
                        Usually {formatPercent(bm.showupPct)} of booked guests
                        arrive
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t pt-5">
            <Label>Guest price sensitivity</Label>
            <div className="grid grid-cols-1 gap-2">
              {SENSITIVITY_CARDS.map((card) => {
                const active = elasticityExact === card.value;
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
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          active ? "bg-primary" : "bg-muted-foreground/30",
                        )}
                      />
                      {card.name}
                    </span>
                    <span className="mt-0.5 block pl-3.5 text-xs leading-snug text-muted-foreground">
                      {card.desc}
                    </span>
                  </button>
                );
              })}
            </div>
            {Number.isFinite(elasticityExact) && elasticityExact < 0 ? (
              <p className="text-xs text-muted-foreground">
                +10% on the rate → about{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {Math.round(Math.abs(elasticityExact) * 10)}%
                </span>{" "}
                fewer rooms sold
              </p>
            ) : null}
          </div>

          {/* Advanced — the exact sensitivity value. */}
          <div className="space-y-2 border-t pt-5">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-sm font-medium text-foreground">
                Advanced
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  advancedOpen && "rotate-180",
                )}
              />
            </button>
            {advancedOpen ? (
              <div className="space-y-2 pt-1">
                <Label htmlFor="m5-elasticity">
                  Exact sensitivity value
                  <span className="ml-1 font-normal text-muted-foreground/70">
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
                />
                <p className="text-xs text-muted-foreground">
                  Negative: the higher the magnitude, the more rooms you lose
                  when the rate goes up.
                </p>
              </div>
            ) : null}
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <Label>Revenue target</Label>
            <p className="text-xs text-muted-foreground">
              how much more revenue per available room
            </p>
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
              />
              <span className="text-xs text-muted-foreground">custom</span>
            </div>
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={running || !hydrated}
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
        {blocked ? (
          <Alert className="border-warn/40 bg-warn/[0.04]">
            <TriangleAlert className="text-warn" />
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
        ) : null}

        {!result && !running ? (
          <div className="rounded-xl border border-dashed bg-card p-6">
            <p className="text-sm font-medium text-foreground">
              No result yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a season, guest price sensitivity and a revenue target,
              then press Find the rate we need.
            </p>
          </div>
        ) : null}

        {running ? (
          <>
            <Skeleton className="h-28 w-full rounded-xl" />
            <StatGridSkeleton cells={4} />
            <ChartSkeleton height={280} />
          </>
        ) : null}

        {result ? (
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
                      in the {result.season.toLowerCase()} season
                    </p>
                  </div>
                  <div className="grid gap-x-10 gap-y-3 sm:grid-cols-2 md:text-right">
                    <div>
                      <p className="text-xs text-muted-foreground">ADR increase</p>
                      <p
                        className={cn(
                          "mt-0.5 text-[17px] font-medium tabular-nums",
                          result.adr_increase_pct >= 0
                            ? "text-up"
                            : "text-down",
                        )}
                      >
                        {result.adr_increase_pct >= 0 ? "+" : ""}
                        {result.adr_increase_pct.toFixed(1)}%
                      </p>
                      <p className="text-[11px] text-muted-foreground/70">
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
                      <p className="text-[11px] text-muted-foreground/70">
                        baseline {formatPercent(result.baseline.occ_0 * 100, 1)}
                      </p>
                    </div>
                  </div>
                </div>
                {result.occupancy_at_required_adr > 1 ? (
                  <p className="mt-4 flex items-start gap-2 border-t pt-3 text-sm font-medium text-warn">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    This target needs{" "}
                    {formatPercent(result.occupancy_at_required_adr * 100, 0)}{" "}
                    occupancy — it can&apos;t be reached by rate alone. Lower
                    the target.
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <StatGrid>
              <StatCard
                label="Required ADR"
                value={formatEuro(result.required_adr, { decimals: 2 })}
                dominant
                sub={`today: ${formatEuro(result.baseline.ADR_0, { decimals: 2 })}`}
              />
              <StatCard
                label="ADR increase"
                value={`${result.adr_increase_pct >= 0 ? "+" : ""}${result.adr_increase_pct.toFixed(1)}%`}
                tone={result.adr_increase_pct >= 0 ? "positive" : "negative"}
                sub="Required vs baseline nightly rate"
              />
              <StatCard
                label="Implied occupancy"
                value={formatPercent(result.occupancy_at_required_adr * 100)}
                sub={`Baseline occupancy ${formatPercent(result.baseline.occ_0 * 100, 1)}`}
              />
              <StatCard
                label="Target RevPAR"
                value={formatEuro(result.target_revpar, { decimals: 2 })}
                sub={`Baseline ${formatEuro(result.baseline.RevPAR_0, { decimals: 2 })} + ${(result.target_uplift * 100).toFixed(0)}%`}
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>What the rate depends on</CardTitle>
              </CardHeader>
              <CardContent>
                <M5TornadoChart tornado={result.tornado} />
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
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
