"use client";

import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { runM5 } from "@/lib/api";
import type { Hotel, M5Result } from "@/lib/types";
import { formatEuro, formatPercent } from "@/lib/format";
import { SEASONS, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M5TornadoChart } from "@/components/charts/m5-tornado-chart";
import { M5SensitivityChart } from "@/components/charts/m5-sensitivity-chart";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* ── Control panel ────────────────────────────────────────── */}
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Pricing setup</CardTitle>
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

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m5-elasticity">Price elasticity</Label>
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                {elasticity.toFixed(2)}
              </span>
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
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m5-uplift">Target RevPAR uplift</Label>
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                +{(uplift * 100).toFixed(0)}%
              </span>
            </div>
            <Slider
              id="m5-uplift"
              min={0.05}
              max={1}
              step={0.05}
              value={uplift}
              onValueChange={(v) => setUplift(typeof v === "number" ? v : v[0])}
            />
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
            {running ? "Goal seeking…" : "Solve for required ADR"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── Results ──────────────────────────────────────────────── */}
      <div className="space-y-4">
        {!result && !running ? (
          <div className="rounded-xl border border-dashed bg-card p-6">
            <p className="text-sm font-medium text-foreground">
              No result yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a season, elasticity and target, then solve.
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
              </CardContent>
            </Card>

            <StatGrid>
              <StatCard
                label="Required ADR"
                value={formatEuro(result.required_adr, { decimals: 2 })}
                dominant
                sub={`Baseline ADR₀ ${formatEuro(result.baseline.ADR_0, { decimals: 2 })}`}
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
                <CardTitle>Sensitivity of the required ADR</CardTitle>
              </CardHeader>
              <CardContent>
                <M5TornadoChart tornado={result.tornado} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Required ADR along each parameter</CardTitle>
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
