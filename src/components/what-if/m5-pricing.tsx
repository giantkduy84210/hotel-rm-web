"use client";

import { useState } from "react";
import { Play, RefreshCw, Tag, Target, TrendingDown, TrendingUp } from "lucide-react";
import { runM5 } from "@/lib/api";
import type { Hotel, M5Result } from "@/lib/types";
import { formatEuro, formatPercent } from "@/lib/format";
import { SEASONS, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { KpiCard } from "@/components/kpi-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, KpiGridSkeleton } from "@/components/loading";
import { M5TornadoChart } from "@/components/charts/m5-tornado-chart";
import { M5SensitivityChart } from "@/components/charts/m5-sensitivity-chart";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function M5Pricing({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [season, setSeason] = useState<Season>("Low");
  const [elasticity, setElasticity] = useState(-0.8);
  const [uplift, setUplift] = useState(0.2);

  const [lastRun, setLastRun] = useState<M5Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    setRunning(true);
    setError(null);
    runM5({ hotel, season, elasticity, target_uplift: uplift })
      .then((data) => {
        setLastRun(data);
        setRunning(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Model run failed.");
        setLastRun(null);
        setRunning(false);
      });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-1 h-fit">
        <CardHeader>
          <CardTitle className="text-base">Pricing target</CardTitle>
          <CardDescription>
            Goal seeking on the RevPAR curve with a constant-elasticity demand
            response
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Hotel</Label>
            <HotelSelect hotels={hotels} value={hotel} onChange={setHotel} className="w-full" />
          </div>

          <div className="space-y-2">
            <Label>Season</Label>
            <Select
              value={season}
              onValueChange={(v) => setSeason(String(v) as Season)}
            >
              <SelectTrigger className="w-full" aria-label="Season">
                <SelectValue placeholder="Season" />
              </SelectTrigger>
              <SelectContent>
                {SEASONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="m5-elasticity">Price elasticity</Label>
              <Badge variant="secondary" className="tabular-nums">
                {elasticity.toFixed(2)}
              </Badge>
            </div>
            <Slider
              id="m5-elasticity"
              min={-0.95}
              max={-0.05}
              step={0.05}
              value={elasticity}
              onValueChange={(v) =>
                setElasticity(typeof v === "number" ? v : v[0])
              }
            />
            <p className="text-xs text-muted-foreground">
              Demand response occ(ADR) = occ₀ · (ADR/ADR₀)ᵉ — the dataset cannot
              estimate it, so set it as a manager.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="m5-uplift">Target RevPAR uplift</Label>
              <Badge variant="secondary" className="tabular-nums">
                +{(uplift * 100).toFixed(0)}%
              </Badge>
            </div>
            <Slider
              id="m5-uplift"
              min={0.05}
              max={1}
              step={0.05}
              value={uplift}
              onValueChange={(v) => setUplift(typeof v === "number" ? v : v[0])}
            />
            <p className="text-xs text-muted-foreground">
              Target RevPAR = baseline RevPAR × (1 + uplift).
            </p>
          </div>

          <Button
            size="lg"
            className="h-12 w-full text-base font-semibold shadow-sm"
            onClick={run}
            disabled={running || !hydrated}
          >
            {running ? (
              <RefreshCw className="size-5 animate-spin" />
            ) : (
              <Play className="size-5" />
            )}
            {running ? "Goal seeking…" : "Solve for required ADR"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-2">
        {!result && !running ? (
          <Card className="h-full">
            <CardContent className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 text-center">
              <Tag className="size-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                Choose a season, elasticity and target, then press “Solve for
                required ADR”.
              </p>
              <p className="max-w-md text-xs text-muted-foreground">
                M5 finds the nightly ADR that reaches the target RevPAR given the
                demand response, and reports the occupancy it implies.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {result ? (
          <>
            <div className="rounded-xl border bg-muted/30 p-6">
              <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Required nightly ADR
                  </p>
                  <p className="mt-1 text-5xl font-bold tabular-nums tracking-tight lg:text-6xl">
                    {formatEuro(result.required_adr, { decimals: 2 })}
                  </p>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    to reach the target RevPAR of{" "}
                    {formatEuro(result.target_revpar, { decimals: 2 })} in the{" "}
                    {result.season.toLowerCase()} season
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 md:text-right">
                  <div>
                    <p className="text-xs text-muted-foreground">ADR increase</p>
                    <p
                      className={cn(
                        "mt-0.5 text-lg font-semibold tabular-nums",
                        result.adr_increase_pct >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400",
                      )}
                    >
                      {result.adr_increase_pct >= 0 ? "+" : ""}
                      {result.adr_increase_pct.toFixed(1)}%
                    </p>
                    <p className="text-xs text-muted-foreground">
                      from baseline {formatEuro(result.baseline.ADR_0, { decimals: 2 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Implied occupancy</p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">
                      {formatPercent(result.occupancy_at_required_adr * 100)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      baseline {formatPercent(result.baseline.occ_0 * 100, 1)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Required ADR"
                value={formatEuro(result.required_adr, { decimals: 2 })}
                sub={`Baseline ADR₀ ${formatEuro(result.baseline.ADR_0, { decimals: 2 })}`}
                hint="The nightly rate the hotel must achieve for RevPAR to hit the target, given the demand response to price."
                icon={Tag}
              />
              <KpiCard
                title="ADR increase"
                value={`${result.adr_increase_pct >= 0 ? "+" : ""}${result.adr_increase_pct.toFixed(1)}%`}
                sub="Required vs baseline nightly rate"
                hint="How much higher (or lower) than the season baseline this rate is — the pricing action to take."
                icon={result.adr_increase_pct >= 0 ? TrendingUp : TrendingDown}
                tone={result.adr_increase_pct >= 0 ? "positive" : "negative"}
              />
              <KpiCard
                title="Implied occupancy"
                value={formatPercent(result.occupancy_at_required_adr * 100)}
                sub={`Baseline occupancy ${formatPercent(result.baseline.occ_0 * 100, 1)}`}
                hint="Occupancy the constant-elasticity demand curve predicts at the required ADR — check it is operationally realistic."
                icon={Target}
              />
              <KpiCard
                title="Target RevPAR"
                value={formatEuro(result.target_revpar, { decimals: 2 })}
                sub={`Baseline ${formatEuro(result.baseline.RevPAR_0, { decimals: 2 })} + ${(result.target_uplift * 100).toFixed(0)}%`}
                hint="Revenue per available room you asked the model to reach — baseline RevPAR times the uplift slider."
                icon={Target}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Sensitivity of the required ADR (tornado)
                </CardTitle>
                <CardDescription>
                  Each parameter moved ±20% independently; bars show the required
                  ADR at −20% and +20% of the input
                </CardDescription>
              </CardHeader>
              <CardContent>
                <M5TornadoChart tornado={result.tornado} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Required ADR along each parameter
                </CardTitle>
                <CardDescription>
                  Seven-point one-way sensitivity curves; all lines cross at the
                  base solution (0%)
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

        {running ? (
          <>
            <Skeleton className="h-[160px] w-full rounded-xl" />
            <KpiGridSkeleton count={4} />
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Sensitivity of the required ADR (tornado)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartSkeleton height={280} />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
