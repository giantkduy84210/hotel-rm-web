"use client";

import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { runM4 } from "@/lib/api";
import type { Hotel, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { SEASONS, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { LedgerCell, LedgerStrip } from "@/components/ledger";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading } from "@/components/section-heading";
import { ChartSkeleton, LedgerSkeleton } from "@/components/loading";
import { M4BookingChart } from "@/components/charts/m4-booking-chart";
import { M4ProfitCurve } from "@/components/charts/m4-profit-curve";
import { Button } from "@/components/ui/button";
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
    <div className="space-y-8">
      <SectionHeading
        number="04"
        title="Overbooking"
        description="Newsvendor booking limit for one night of a season — the smallest B with P(S ≥ C) ≥ r / (r + c_w), the critical ratio for binomial show-ups"
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* ── Control rail ────────────────────────────────────── */}
        <aside className="desk-panel h-fit space-y-6 p-5">
          <div className="space-y-2">
            <Label className="text-[13px]">Hotel</Label>
            <HotelSelect hotels={hotels} value={hotel} onChange={setHotel} className="w-full" />
          </div>

          <div className="space-y-2">
            <Label className="text-[13px]">Season</Label>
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

          <div className="space-y-2.5 border-t border-hairline pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-cutoff" className="text-[13px]">
                Cut-off before arrival
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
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
            <p className="text-[12px] leading-relaxed text-ink-secondary">
              The show-up probability is estimated from bookings still on the
              books {cutoff} days out.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-walk" className="text-[13px]">
                Walk cost multiple
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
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
            <p className="text-[12px] leading-relaxed text-ink-secondary">
              Cost of walking a guest, as a multiple of the season ADR.
            </p>
          </div>

          <div className="space-y-2.5 border-t border-hairline pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m4-override" className="text-[13px]">
                Override show-up probability
              </Label>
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
              <p className="text-[12px] leading-relaxed text-ink-secondary">
                Otherwise estimated from the on-the-books bookings of the season.
              </p>
            )}
          </div>

          <Button
            variant="brass"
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
        </aside>

        {/* ── Results ───────────────────────────────────────────── */}
        <div className="space-y-10">
          {!result && !running ? (
            <div className="flex flex-col items-start gap-2 border-t border-hairline-strong pt-6">
              <p className="font-display text-[18px] font-medium text-ink">
                No booking limit on the desk yet
              </p>
              <p className="max-w-xl text-[13.5px] leading-relaxed text-ink-secondary">
                Pick a hotel and season, then press “Compute booking limit”. M4
                finds the smallest booking limit B with P(S ≥ C) ≥ r / (r + c_w) —
                the newsvendor critical ratio for binomial show-ups.
              </p>
            </div>
          ) : null}

          {running ? (
            <>
              <Skeleton className="h-24 w-full rounded-md" />
              <LedgerSkeleton cells={4} />
              <ChartSkeleton height={320} />
            </>
          ) : null}

          {result ? (
            <>
              {/* The answer — a huge mono number, no card around it */}
              <div className="flex flex-col gap-6 border-y border-hairline-strong py-6 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="micro-label mb-2">Optimal booking limit B*</p>
                  <p className="ledger-figure text-[56px] font-medium text-viridian">
                    {formatNumber(result.B_star)}
                  </p>
                  <p className="mt-2 text-[13.5px] text-ink-secondary">
                    bookings to accept for one {result.season.toLowerCase()}-season
                    night at {result.hotel}
                  </p>
                </div>
                <div className="grid gap-x-10 gap-y-3 sm:grid-cols-3 md:text-right">
                  <div>
                    <p className="text-[12px] text-ink-secondary">
                      Physical capacity
                    </p>
                    <p className="mt-0.5 font-mono text-[17px] font-medium tabular-nums">
                      {formatNumber(result.capacity)} rooms
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] text-ink-secondary">
                      Overbooking level
                    </p>
                    <p className="mt-0.5 font-mono text-[17px] font-medium tabular-nums text-brass">
                      +{formatNumber(result.overbooking_level)} rooms
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] text-ink-secondary">
                      Expected profit
                    </p>
                    <p className="mt-0.5 font-mono text-[17px] font-medium tabular-nums">
                      {formatEuro(result.expected_profit)}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      MC 95% CI {formatEuro(result.mc.profit_ci95[0], { compact: true })}–
                      {formatEuro(result.mc.profit_ci95[1], { compact: true })}
                    </p>
                  </div>
                </div>
              </div>

              <LedgerStrip>
                <LedgerCell
                  label="Show-up probability"
                  value={formatPercent(result.showup_probability * 100, 2)}
                  dominant
                  sub={
                    result.showup_override_used
                      ? "Management override"
                      : `${formatNumber(result.kept)} of ${formatNumber(result.on_books)} on-books kept`
                  }
                  hint="Share of bookings still on the books at the cut-off that finally show up — the cancellation risk the policy absorbs."
                />
                <LedgerCell
                  label="Critical ratio"
                  value={formatPercent(result.critical_ratio * 100, 2)}
                  sub="r / (r + c_w) — service level"
                  hint="The newsvendor service level: overbook until the chance of filling the hotel reaches this ratio of room rate to walk cost."
                />
                <LedgerCell
                  label="P(at least one walk)"
                  value={formatPercent(result.p_walk_at_least_one * 100, 2)}
                  sub="At the optimal booking limit B*"
                  hint="Probability that at least one guest has to be walked to a nearby hotel when B* bookings are accepted."
                />
                <LedgerCell
                  label="Expected walks"
                  value={formatNumber(result.expected_walks, 2)}
                  sub={`Walk cost ${formatEuro(result.walk_cost, { decimals: 2 })} per guest`}
                  hint="Average number of guests walked per night under the optimal policy."
                />
              </LedgerStrip>

              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-ink">
                  Expected profit by booking limit
                </h3>
                <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
                  π(B) = r·E[min(S,C)] − c_w·E[(S−C)⁺] with S ~ Binomial(B, p) —
                  the curve peaks at B*. Hover any point to see the trade-off
                  between extra revenue and walk costs.
                </p>
                <M4ProfitCurve
                  capacity={result.capacity}
                  bStar={result.B_star}
                  showupProbability={result.showup_probability}
                  adr={result.adr}
                  walkCost={result.walk_cost}
                />
              </div>

              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-ink">
                  Capacity, booking limit and expected arrivals
                </h3>
                <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
                  {result.hotel} · {result.season} season · cut-off{" "}
                  {result.cutoff_days} days · walk cost{" "}
                  {formatEuro(result.walk_cost, { decimals: 2 })}
                </p>
                <M4BookingChart
                  capacity={result.capacity}
                  bStar={result.B_star}
                  expectedArrivals={result.B_star * result.showup_probability}
                />
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t border-hairline pt-4 text-[12px] text-ink-secondary sm:grid-cols-3">
                  <span>
                    Season ADR:{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatEuro(result.adr, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    Walk cost:{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatEuro(result.walk_cost, { decimals: 2 })}
                    </span>
                  </span>
                  <span>
                    MC verification:{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatNumber(result.mc.reps)} reps · mean{" "}
                      {formatEuro(result.mc.profit_mean)}
                    </span>
                  </span>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
