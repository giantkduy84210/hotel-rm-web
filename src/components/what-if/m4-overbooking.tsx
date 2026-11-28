"use client";

import { useState } from "react";
import { Play, RefreshCw, TriangleAlert } from "lucide-react";
import { runM4 } from "@/lib/api";
import type { Hotel, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { SEASONS, seasonBenchmark, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { AdornedInput } from "@/components/adorned-input";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { M4BookingChart } from "@/components/charts/m4-booking-chart";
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
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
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

/* Cost of walking a guest, as a multiple of the season rate. */
const WALK_COST_PRESETS = [
  { value: "1", label: "×1" },
  { value: "1.5", label: "×1.5 · Standard" },
  { value: "2", label: "×2" },
];

export function M4Overbooking({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [season, setSeason] = useState<Season>("High");
  const [cutoff, setCutoff] = useState(7);
  const [walkCostMultiple, setWalkCostMultiple] = useState(1.5);
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overridePct, setOverridePct] = useState("94.0");

  const [lastRun, setLastRun] = useState<M4Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Live context from the warehouse benchmarks. */
  const benchmark = seasonBenchmark(hotel, season);
  const overridePctValue = Number(overridePct);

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
      const parsed = Number(overridePct) / 100;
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
          <CardDescription>How many bookings should we accept?</CardDescription>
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

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-cutoff">Decide this many days before arrival</Label>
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
            <p className="text-xs text-muted-foreground">
              Only bookings already on the books by then are counted. 7 days is
              typical.
            </p>
          </div>

          <div className="space-y-2.5">
            <Label>Cost of walking a guest</Label>
            <ToggleGroup
              ariaLabel="Cost of walking a guest"
              options={WALK_COST_PRESETS}
              value={String(walkCostMultiple)}
              onChange={(v) => setWalkCostMultiple(Number(v))}
              className="w-full"
            />
            {benchmark ? (
              <p className="text-xs text-muted-foreground">
                ≈{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {formatEuro(walkCostMultiple * benchmark.adr, { decimals: 0 })}
                </span>{" "}
                per walked guest ({String(walkCostMultiple)} ×{" "}
                {formatEuro(benchmark.adr, { decimals: 0 })} season rate)
              </p>
            ) : null}
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-override">
                Your own estimate of arrivals
                <span className="ml-1 font-normal text-muted-foreground/70">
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
                />
                {benchmark ? (
                  <p className="text-xs text-muted-foreground">
                    Usually {formatPercent(benchmark.showupPct, 0)} in {season}{" "}
                    season at {hotel}
                  </p>
                ) : null}
                {Number.isFinite(overridePctValue) ? (
                  <p className="text-xs text-muted-foreground">
                    ≈{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(Math.max(0, 100 - overridePctValue))}
                    </span>{" "}
                    no-shows per 100 bookings
                  </p>
                ) : null}
              </>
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
              Pick a hotel and season, then press Recommend a booking limit.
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

        {result ? (
          <>
            {/* The answer */}
            <Card>
              <CardContent className="py-6">
                {result.hit_scan_bound ? (
                  <div className="flex items-start gap-3">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn" />
                    <div>
                      <p className="text-[15px] font-semibold text-foreground">
                        No interior optimum found below{" "}
                        {formatNumber(result.B_star)} — demand almost never
                        fills at this arrival rate.
                      </p>
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        Expected profit keeps rising with more bookings up to
                        the model&apos;s scan bound ({formatNumber(result.B_star)}),
                        so there is no trade-off to optimise here — the hotel
                        would need implausibly many bookings on the books
                        before turning a guest away pays off.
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
                        You have {formatNumber(result.capacity)} rooms · expect ~
                        {formatNumber(
                          Math.round(
                            result.B_star * (1 - result.showup_probability),
                          ),
                        )}{" "}
                        no-shows
                      </p>
                    </div>
                    <div className="grid gap-x-10 gap-y-3 sm:grid-cols-3 md:text-right">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Rooms in hotel
                        </p>
                        <p className="mt-0.5 text-[17px] font-medium tabular-nums text-foreground">
                          {formatNumber(result.capacity)} rooms
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Extra bookings
                        </p>
                        <p className="mt-0.5 text-[17px] font-medium tabular-nums text-primary">
                          +{formatNumber(result.overbooking_level)} over your{" "}
                          {formatNumber(result.capacity)} rooms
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
                value={formatPercent(result.showup_probability * 100, 2)}
                dominant
                sub={
                  result.showup_override_used
                    ? "Your own estimate"
                    : `Based on ${formatNumber(result.kept)} of ${formatNumber(result.on_books)} bookings`
                }
              />
              <StatCard
                label="Chance of walking at least one guest"
                value={formatPercent(result.p_walk_at_least_one * 100, 2)}
                sub={result.hit_scan_bound ? "At the scan bound" : "At the recommended limit"}
              />
              <StatCard
                label="Walked guests to expect"
                value={formatNumber(result.expected_walks, 2)}
                sub={`Costs ${formatEuro(result.walk_cost, { decimals: 2 })} per guest`}
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>
                  {result.hit_scan_bound
                    ? "Profit at every booking limit (no optimum below the scan bound)"
                    : `Why ${formatNumber(result.B_star)}? Profit at every booking limit`}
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
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  Rooms, bookings and expected arrivals
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    {result.hotel} · {result.season} season · decided{" "}
                    {result.cutoff_days} days ahead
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
                    Season average rate:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.adr, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    Cost per walked guest:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(result.walk_cost, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    Checked by simulating{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(result.mc.reps)}
                    </span>{" "}
                    arrival nights · average profit{" "}
                    <span className="font-medium tabular-nums text-foreground">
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
