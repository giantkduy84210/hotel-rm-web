"use client";

import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { runM2 } from "@/lib/api";
import type { Hotel, M2Result } from "@/lib/types";
import { formatEuro, formatDate, formatNumber, formatPercent, formatSignedEuro } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { LedgerCell, LedgerStrip } from "@/components/ledger";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading } from "@/components/section-heading";
import { ChartSkeleton, LedgerSkeleton } from "@/components/loading";
import { M2DistributionChart } from "@/components/charts/m2-distribution-chart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

export function M2GroupDecision({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [arrival, setArrival] = useState("2016-08-15");
  const [nights, setNights] = useState(3);
  const [rooms, setRooms] = useState(25);
  const [rate, setRate] = useState(100);
  const [pHighOverride, setPHighOverride] = useState("");

  const [lastRun, setLastRun] = useState<M2Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    setRunning(true);
    setError(null);
    const params: Parameters<typeof runM2>[0] = {
      hotel,
      arrival_date: arrival,
      nights,
      rooms,
      rate,
    };
    const pHigh = Number(pHighOverride);
    if (pHighOverride !== "" && Number.isFinite(pHigh) && pHigh > 0) {
      params.p_H = pHigh;
    }
    runM2(params)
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
        number="02"
        title="Group decision"
        description={`Littlewood two-class rule for ${formatDate(arrival)} — protect y* rooms for full-fare transient demand, then take the group if it fits the unprotected remainder`}
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* ── Control rail ────────────────────────────────────── */}
        <aside className="desk-panel h-fit space-y-6 p-5">
          <div className="space-y-2">
            <Label className="text-[13px]">Hotel</Label>
            <HotelSelect hotels={hotels} value={hotel} onChange={setHotel} className="w-full" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="m2-arrival" className="text-[13px]">
              Arrival date
            </Label>
            <Input
              id="m2-arrival"
              type="date"
              value={arrival}
              min="2015-10-01"
              max="2017-08-31"
              onChange={(e) => setArrival(e.target.value)}
            />
          </div>

          <div className="space-y-2.5 border-t border-hairline pt-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-nights" className="text-[13px]">
                Nights
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
                {nights}
              </span>
            </div>
            <Slider
              id="m2-nights"
              min={1}
              max={14}
              step={1}
              value={nights}
              onValueChange={(v) => setNights(typeof v === "number" ? v : v[0])}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-rooms" className="text-[13px]">
                Rooms requested
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
                {rooms}
              </span>
            </div>
            <Slider
              id="m2-rooms"
              min={1}
              max={100}
              step={1}
              value={rooms}
              onValueChange={(v) => setRooms(typeof v === "number" ? v : v[0])}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="m2-rate" className="text-[13px]">
                Group rate (p_L)
              </Label>
              <span className="font-mono text-[13px] font-medium text-ink">
                {formatEuro(rate)}
              </span>
            </div>
            <Slider
              id="m2-rate"
              min={40}
              max={400}
              step={5}
              value={rate}
              onValueChange={(v) => setRate(typeof v === "number" ? v : v[0])}
            />
            <p className="text-[12px] text-ink-secondary">
              Must stay below the transient rate p_H.
            </p>
          </div>

          <div className="space-y-2 border-t border-hairline pt-5">
            <Label htmlFor="m2-ph" className="text-[13px]">
              Transient rate p_H override
              <span className="ml-1 font-normal text-ink-muted">(optional)</span>
            </Label>
            <Input
              id="m2-ph"
              type="number"
              min={1}
              max={1000}
              step={1}
              placeholder="Season average"
              value={pHighOverride}
              onChange={(e) => setPHighOverride(e.target.value)}
            />
            <p className="text-[12px] text-ink-secondary">
              Leave empty to use the {result?.season ?? "season"} average from the
              warehouse.
            </p>
          </div>

          <Button
            variant="brass"
            size="lg"
            className="w-full"
            onClick={run}
            disabled={running || !hydrated || !arrival}
          >
            {running ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {running ? "Evaluating…" : "Evaluate decision"}
          </Button>

          {error ? <ErrorNote message={error} /> : null}
        </aside>

        {/* ── Verdict and evidence ──────────────────────────────── */}
        <div className="space-y-10">
          {!result && !running ? (
            <div className="flex flex-col items-start gap-2 border-t border-hairline-strong pt-6">
              <p className="font-display text-[18px] font-medium text-ink">
                The desk is waiting on a group request
              </p>
              <p className="max-w-xl text-[13.5px] leading-relaxed text-ink-secondary">
                Set the request on the left and press “Evaluate decision”. M2 applies
                the Littlewood two-class rule: it protects y* rooms for full-fare
                transient demand, then accepts the group if it fits the unprotected
                remainder — and prices the trade-off in euros.
              </p>
            </div>
          ) : null}

          {running ? (
            <>
              <Skeleton className="h-28 w-full rounded-md" />
              <LedgerSkeleton cells={4} />
              <ChartSkeleton height={280} />
            </>
          ) : null}

          {result ? (
            <>
              {/* The verdict — a serif sentence in a quiet ruled block */}
              <blockquote
                className={cn(
                  "border-y border-hairline-strong py-6",
                  result.accept ? "" : "",
                )}
              >
                <p className="font-display text-[24px] leading-snug font-medium tracking-tight text-ink">
                  {result.accept ? (
                    <>
                      <span className="text-up">Accept this group</span> —{" "}
                      {result.rooms} rooms fit inside{" "}
                      {formatNumber(result.unprotected_capacity, 1)} rooms of
                      unprotected capacity (C − y*), so the group does not crowd
                      out full-fare demand.
                    </>
                  ) : (
                    <>
                      <span className="text-down">Reject this group</span> —{" "}
                      {result.rooms} rooms exceed the{" "}
                      {formatNumber(result.unprotected_capacity, 1)} rooms of
                      unprotected capacity (C − y*); protect{" "}
                      {formatNumber(result.y_star, 0)} rooms for late transient
                      demand at {formatEuro(result.p_H, { decimals: 2 })}.
                    </>
                  )}
                </p>
                <footer className="mt-3 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-secondary">
                  <span>
                    Expected revenue difference of accepting vs rejecting:
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[13px] font-medium",
                      result.delta_revenue >= 0 ? "text-up" : "text-down",
                    )}
                  >
                    {formatSignedEuro(result.delta_revenue)}
                  </span>
                  <span>over {result.nights} nights.</span>
                </footer>
              </blockquote>

              <LedgerStrip>
                <LedgerCell
                  label="Expected Δ revenue"
                  value={formatSignedEuro(result.delta_revenue)}
                  dominant
                  tone={result.delta_revenue >= 0 ? "positive" : "negative"}
                  sub="Accept vs reject, over all nights"
                  hint="How much extra revenue accepting the group is expected to bring compared to saving the rooms for full-fare transient guests."
                />
                <LedgerCell
                  label="Breakeven group rate"
                  value={formatEuro(result.breakeven_rate, { decimals: 2 })}
                  sub="Profitable at or above this rate"
                  hint="The nightly group rate at which accepting and rejecting are equally good — negotiate up to this point."
                />
                <LedgerCell
                  label="Protection level y*"
                  value={formatNumber(result.y_star, 1)}
                  sub="Rooms protected for transients"
                  hint="Rooms held back for full-fare transient demand; the group can only use the capacity left over."
                />
                <LedgerCell
                  label="Transient rate p_H"
                  value={formatEuro(result.p_H, { decimals: 2 })}
                  sub={`${result.season} season average`}
                  hint="The full-fare (transient) average daily rate the hotel achieves in this season — the rate the protected rooms earn."
                />
              </LedgerStrip>

              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-ink">
                  Transient demand distribution
                </h3>
                <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
                  D_H ~ N(μ, σ) for {formatDate(result.arrival_date)} — the group is
                  accepted when it fits C − y*, where the Littlewood ratio p_L / p_H
                  sets y*
                </p>
                <M2DistributionChart result={result} />
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t border-hairline pt-4 text-[12px] text-ink-secondary sm:grid-cols-3">
                  <span>
                    μ (expected demand):{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatNumber(result.mu, 1)} rooms
                    </span>
                  </span>
                  <span>
                    σ (demand std):{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatNumber(result.sigma, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Capacity C:{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatNumber(result.capacity)} rooms
                    </span>
                  </span>
                  <span>
                    Unprotected capacity:{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatNumber(result.unprotected_capacity, 1)} rooms
                    </span>
                  </span>
                  <span>
                    Transient share:{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatPercent(result.transient_share * 100)}
                    </span>
                  </span>
                  <span>
                    Group revenue at stake:{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatEuro(result.rooms * result.nights * result.p_L)}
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
