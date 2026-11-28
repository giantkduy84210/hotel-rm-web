"use client";

import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { runM4 } from "@/lib/api";
import type { Hotel, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { SEASONS, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M4BookingChart } from "@/components/charts/m4-booking-chart";
import { M4ProfitCurve } from "@/components/charts/m4-profit-curve";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [season, setSeason] = useState<Season>("High");
  const [cutoff, setCutoff] = useState(7);
  const [walkCostMultiple, setWalkCostMultiple] = useState(1.5);
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overrideValue, setOverrideValue] = useState("0.94");

  const [lastRun, setLastRun] = useState<M4Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    setRunning(true);
    setError(null);
    const params: Parameters<typeof runM4>[0] = {
      hotel,
      season,
      cutoff,
      walk_cost_multiple: walkCostMultiple,
    };
    if (overrideEnabled) {
      const parsed = Number(overrideValue);
      if (Number.isFinite(parsed) && parsed >= 0.05 && parsed <= 1) {
        params.showup_override = parsed;
      }
    }
    runM4(params)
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
          <CardTitle>Overbooking setup</CardTitle>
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
              <Label htmlFor="m4-cutoff">Cut-off before arrival</Label>
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                {cutoff} days
              </span>
            </div>
            <Slider
              id="m4-cutoff"
              min={1}
              max={30}
              step={1}
              value={cutoff}
              onValueChange={(v) => setCutoff(typeof v === "number" ? v : v[0])}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-walk">Walk cost multiple</Label>
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                × {walkCostMultiple.toFixed(1)} ADR
              </span>
            </div>
            <Slider
              id="m4-walk"
              min={0.5}
              max={5}
              step={0.1}
              value={walkCostMultiple}
              onValueChange={(v) =>
                setWalkCostMultiple(typeof v === "number" ? v : v[0])
              }
            />
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-override">Override show-up probability</Label>
              <Switch
                id="m4-override"
                checked={overrideEnabled}
                onCheckedChange={(v) => setOverrideEnabled(Boolean(v))}
              />
            </div>
            {overrideEnabled ? (
              <Input
                type="number"
                min={0.05}
                max={1}
                step={0.01}
                value={overrideValue}
                onChange={(e) => setOverrideValue(e.target.value)}
                aria-label="Show-up probability override"
              />
            ) : null}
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
            {running ? "Computing policy…" : "Compute booking limit"}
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
              Pick a hotel and season, then press Compute booking limit.
            </p>
          </div>
        ) : null}

        {running ? (
          <>
            <Skeleton className="h-28 w-full rounded-xl" />
            <StatGridSkeleton cells={4} />
            <ChartSkeleton height={320} />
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
                      Optimal booking limit B*
                    </p>
                    <p className="mt-1 text-[48px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                      {formatNumber(result.B_star)}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      bookings for one {result.season.toLowerCase()}-season night at {result.hotel}
                    </p>
                  </div>
                  <div className="grid gap-x-10 gap-y-3 sm:grid-cols-3 md:text-right">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Physical capacity
                      </p>
                      <p className="mt-0.5 text-[17px] font-medium tabular-nums text-foreground">
                        {formatNumber(result.capacity)} rooms
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Overbooking level
                      </p>
                      <p className="mt-0.5 text-[17px] font-medium tabular-nums text-primary">
                        +{formatNumber(result.overbooking_level)} rooms
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Expected profit
                      </p>
                      <p className="mt-0.5 text-[17px] font-medium tabular-nums text-foreground">
                        {formatEuro(result.expected_profit)}
                      </p>
                      <p className="text-[11px] text-muted-foreground/70">
                        MC 95% CI {formatEuro(result.mc.profit_ci95[0], { compact: true })}–
                        {formatEuro(result.mc.profit_ci95[1], { compact: true })}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <StatGrid>
              <StatCard
                label="Show-up probability"
                value={formatPercent(result.showup_probability * 100, 2)}
                dominant
                sub={
                  result.showup_override_used
                    ? "Management override"
                    : `${formatNumber(result.kept)} of ${formatNumber(result.on_books)} on-books kept`
                }
              />
              <StatCard
                label="Critical ratio"
                value={formatPercent(result.critical_ratio * 100, 2)}
                sub="r / (r + c_w) — service level"
              />
              <StatCard
                label="P(at least one walk)"
                value={formatPercent(result.p_walk_at_least_one * 100, 2)}
                sub="At booking limit B*"
              />
              <StatCard
                label="Expected walks"
                value={formatNumber(result.expected_walks, 2)}
                sub={`Walk cost ${formatEuro(result.walk_cost, { decimals: 2 })} per guest`}
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>Expected profit by booking limit</CardTitle>
              </CardHeader>
              <CardContent>
                <M4ProfitCurve
                  capacity={result.capacity}
                  bStar={result.B_star}
                  showupProbability={result.showup_probability}
                  adr={result.adr}
                  walkCost={result.walk_cost}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  Capacity, booking limit and expected arrivals
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    {result.hotel} · {result.season} · cut-off {result.cutoff_days}d
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <M4BookingChart
                  capacity={result.capacity}
                  bStar={result.B_star}
                  expectedArrivals={result.B_star * result.showup_probability}
                />
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t pt-4 text-xs text-muted-foreground sm:grid-cols-3">
                  <span>
                    Season ADR:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.adr, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    Walk cost:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.walk_cost, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    MC verification:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.mc.reps)} reps · mean{" "}
                      {formatEuro(result.mc.profit_mean)}
                    </span>
                  </span>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
