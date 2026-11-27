"use client";

import { useState } from "react";
import {
  DoorOpen,
  Play,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { runM4 } from "@/lib/api";
import type { Hotel, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { SEASONS, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { KpiCard } from "@/components/kpi-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, KpiGridSkeleton } from "@/components/loading";
import { M4BookingChart } from "@/components/charts/m4-booking-chart";
import { M4ProfitCurve } from "@/components/charts/m4-profit-curve";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-1 h-fit">
        <CardHeader>
          <CardTitle className="text-base">Overbooking policy</CardTitle>
          <CardDescription>
            Newsvendor booking limit for one night of a season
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
              <Label htmlFor="m4-cutoff">Cut-off before arrival</Label>
              <Badge variant="secondary" className="tabular-nums">
                {cutoff} days
              </Badge>
            </div>
            <Slider
              id="m4-cutoff"
              min={1}
              max={30}
              step={1}
              value={cutoff}
              onValueChange={(v) => setCutoff(typeof v === "number" ? v : v[0])}
            />
            <p className="text-xs text-muted-foreground">
              The show-up probability is estimated from bookings still on the
              books {cutoff} days out.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-walk">Walk cost multiple</Label>
              <Badge variant="secondary" className="tabular-nums">
                × {walkCostMultiple.toFixed(1)} ADR
              </Badge>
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
            <p className="text-xs text-muted-foreground">
              Cost of walking a guest, as a multiple of the season ADR.
            </p>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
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
            ) : (
              <p className="text-xs text-muted-foreground">
                Otherwise estimated from the on-the-books bookings of the season.
              </p>
            )}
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
            {running ? "Computing policy…" : "Compute booking limit"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-2">
        {!result && !running ? (
          <Card className="h-full">
            <CardContent className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 text-center">
              <ShieldAlert className="size-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                Pick a hotel and season, then press “Compute booking limit”.
              </p>
              <p className="max-w-md text-xs text-muted-foreground">
                M4 finds the smallest booking limit B with P(S ≥ C) ≥ r / (r + c_w)
                — the newsvendor critical ratio for binomial show-ups.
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
                    Optimal booking limit B*
                  </p>
                  <p className="mt-1 text-5xl font-bold tabular-nums tracking-tight lg:text-6xl">
                    {formatNumber(result.B_star)}
                  </p>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    bookings to accept for one {result.season.toLowerCase()}-season
                    night at {result.hotel}
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3 md:text-right">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Physical capacity
                    </p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">
                      {formatNumber(result.capacity)} rooms
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Overbooking level
                    </p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                      +{formatNumber(result.overbooking_level)} rooms
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Expected profit
                    </p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">
                      {formatEuro(result.expected_profit)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      MC 95% CI {formatEuro(result.mc.profit_ci95[0], { compact: true })}–
                      {formatEuro(result.mc.profit_ci95[1], { compact: true })}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Show-up probability"
                value={formatPercent(result.showup_probability * 100, 2)}
                sub={
                  result.showup_override_used
                    ? "Management override"
                    : `${formatNumber(result.kept)} of ${formatNumber(result.on_books)} on-books kept`
                }
                hint="Share of bookings still on the books at the cut-off that finally show up — the cancellation risk the policy absorbs."
                icon={Users}
              />
              <KpiCard
                title="Critical ratio"
                value={formatPercent(result.critical_ratio * 100, 2)}
                sub="r / (r + c_w) — service level"
                hint="The newsvendor service level: overbook until the chance of filling the hotel reaches this ratio of room rate to walk cost."
                icon={DoorOpen}
              />
              <KpiCard
                title="P(at least one walk)"
                value={formatPercent(result.p_walk_at_least_one * 100, 2)}
                sub="At the optimal booking limit B*"
                hint="Probability that at least one guest has to be walked to a nearby hotel when B* bookings are accepted."
                icon={ShieldAlert}
              />
              <KpiCard
                title="Expected walks"
                value={formatNumber(result.expected_walks, 2)}
                sub={`Walk cost ${formatEuro(result.walk_cost, { decimals: 2 })} per guest`}
                hint="Average number of guests walked per night under the optimal policy."
                icon={Play}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Expected profit by booking limit
                </CardTitle>
                <CardDescription>
                  π(B) = r·E[min(S,C)] − c_w·E[(S−C)⁺] with S ~ Binomial(B, p) —
                  the curve peaks at B*. Hover any point to see the trade-off
                  between extra revenue and walk costs.
                </CardDescription>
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
                <CardTitle className="text-base">
                  Capacity, booking limit and expected arrivals
                </CardTitle>
                <CardDescription>
                  {result.hotel} · {result.season} season · cut-off{" "}
                  {result.cutoff_days} days · walk cost{" "}
                  {formatEuro(result.walk_cost, { decimals: 2 })}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <M4BookingChart
                  capacity={result.capacity}
                  bStar={result.B_star}
                  expectedArrivals={result.B_star * result.showup_probability}
                />
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-3">
                  <span>
                    Season ADR:{" "}
                    <span className="font-medium text-foreground">
                      {formatEuro(result.adr, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    Walk cost:{" "}
                    <span className="font-medium text-foreground">
                      {formatEuro(result.walk_cost, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    MC verification:{" "}
                    <span className="font-medium text-foreground">
                      {formatNumber(result.mc.reps)} reps · mean{" "}
                      {formatEuro(result.mc.profit_mean)}
                    </span>
                  </span>
                </div>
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
                  Expected profit by booking limit
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartSkeleton height={320} />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
