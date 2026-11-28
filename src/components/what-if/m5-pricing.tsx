"use client";

import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { runM5 } from "@/lib/api";
import type { Hotel, M5Result } from "@/lib/types";
import { formatEuro, formatPercent } from "@/lib/format";
import { SEASONS, type Season } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { LedgerCell, LedgerStrip } from "@/components/ledger";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading } from "@/components/section-heading";
import { ChartSkeleton, LedgerSkeleton } from "@/components/loading";
import { M5TornadoChart } from "@/components/charts/m5-tornado-chart";
import { M5SensitivityChart } from "@/components/charts/m5-sensitivity-chart";
import { Button } from "@/components/ui/button";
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
    <div className="space-y-8">
      <SectionHeading
        number="05"
        title="Pricing"
        description="Goal seeking on the RevPAR curve with a constant-elasticity demand response — the nightly ADR the target implies, and the occupancy it costs"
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
              <Label htmlFor="m5-elasticity" className="text-[13px]">
                Price elasticity
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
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
            <p className="text-[12px] leading-relaxed text-ink-secondary">
              Demand response occ(ADR) = occ₀ · (ADR/ADR₀)ᵉ — the dataset cannot
              estimate it, so set it as a manager.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m5-uplift" className="text-[13px]">
                Target RevPAR uplift
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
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
            <p className="text-[12px] leading-relaxed text-ink-secondary">
              Target RevPAR = baseline RevPAR × (1 + uplift).
            </p>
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
            {running ? "Goal seeking…" : "Solve for required ADR"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </aside>

        {/* ── Results ───────────────────────────────────────────── */}
        <div className="space-y-10">
          {!result && !running ? (
            <div className="flex flex-col items-start gap-2 border-t border-hairline-strong pt-6">
              <p className="font-display text-[18px] font-medium text-ink">
                Set a target, then solve
              </p>
              <p className="max-w-xl text-[13.5px] leading-relaxed text-ink-secondary">
                Choose a season, elasticity and target, then press “Solve for
                required ADR”. M5 finds the nightly ADR that reaches the target
                RevPAR given the demand response, and reports the occupancy it
                implies.
              </p>
            </div>
          ) : null}

          {running ? (
            <>
              <Skeleton className="h-24 w-full rounded-md" />
              <LedgerSkeleton cells={4} />
              <ChartSkeleton height={280} />
            </>
          ) : null}

          {result ? (
            <>
              {/* The answer — a large serif number on the ruled line */}
              <div className="flex flex-col gap-6 border-y border-hairline-strong py-6 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="micro-label mb-2">Required nightly ADR</p>
                  <p className="display-figure text-[56px] text-ink">
                    {formatEuro(result.required_adr, { decimals: 2 })}
                  </p>
                  <p className="mt-2 text-[13.5px] text-ink-secondary">
                    to reach the target RevPAR of{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatEuro(result.target_revpar, { decimals: 2 })}
                    </span>{" "}
                    in the {result.season.toLowerCase()} season
                  </p>
                </div>
                <div className="grid gap-x-10 gap-y-3 sm:grid-cols-2 md:text-right">
                  <div>
                    <p className="text-[12px] text-ink-secondary">ADR increase</p>
                    <p
                      className={cn(
                        "mt-0.5 font-mono text-[17px] font-medium tabular-nums",
                        result.adr_increase_pct >= 0
                          ? "text-up"
                          : "text-down",
                      )}
                    >
                      {result.adr_increase_pct >= 0 ? "+" : ""}
                      {result.adr_increase_pct.toFixed(1)}%
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      from baseline {formatEuro(result.baseline.ADR_0, { decimals: 2 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] text-ink-secondary">
                      Implied occupancy
                    </p>
                    <p className="mt-0.5 font-mono text-[17px] font-medium tabular-nums">
                      {formatPercent(result.occupancy_at_required_adr * 100)}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      baseline {formatPercent(result.baseline.occ_0 * 100, 1)}
                    </p>
                  </div>
                </div>
              </div>

              <LedgerStrip>
                <LedgerCell
                  label="Required ADR"
                  value={formatEuro(result.required_adr, { decimals: 2 })}
                  dominant
                  sub={`Baseline ADR₀ ${formatEuro(result.baseline.ADR_0, { decimals: 2 })}`}
                  hint="The nightly rate the hotel must achieve for RevPAR to hit the target, given the demand response to price."
                />
                <LedgerCell
                  label="ADR increase"
                  value={`${result.adr_increase_pct >= 0 ? "+" : ""}${result.adr_increase_pct.toFixed(1)}%`}
                  tone={result.adr_increase_pct >= 0 ? "positive" : "negative"}
                  sub="Required vs baseline nightly rate"
                  hint="How much higher (or lower) than the season baseline this rate is — the pricing action to take."
                />
                <LedgerCell
                  label="Implied occupancy"
                  value={formatPercent(result.occupancy_at_required_adr * 100)}
                  sub={`Baseline occupancy ${formatPercent(result.baseline.occ_0 * 100, 1)}`}
                  hint="Occupancy the constant-elasticity demand curve predicts at the required ADR — check it is operationally realistic."
                />
                <LedgerCell
                  label="Target RevPAR"
                  value={formatEuro(result.target_revpar, { decimals: 2 })}
                  sub={`Baseline ${formatEuro(result.baseline.RevPAR_0, { decimals: 2 })} + ${(result.target_uplift * 100).toFixed(0)}%`}
                  hint="Revenue per available room you asked the model to reach — baseline RevPAR times the uplift slider."
                />
              </LedgerStrip>

              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-ink">
                  Sensitivity of the required ADR (tornado)
                </h3>
                <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
                  Each parameter moved ±20% independently; bars show the required
                  ADR at −20% and +20% of the input
                </p>
                <M5TornadoChart tornado={result.tornado} />
              </div>

              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-ink">
                  Required ADR along each parameter
                </h3>
                <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
                  Seven-point one-way sensitivity curves; all lines cross at the
                  base solution (0%)
                </p>
                <M5SensitivityChart
                  sensitivity={result.sensitivity}
                  base={result.required_adr}
                />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
