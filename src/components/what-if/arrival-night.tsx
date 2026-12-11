"use client";

import { useEffect, useRef, useState } from "react";
import { ArrivalNightField, DATA_TODAY, addIsoDays, arrivalTiming } from "@/components/what-if/arrival-night-field";
import { WalkCostField, WALK_COST_DEFAULT } from "@/components/what-if/walk-cost-field";
import { cn } from "cn";
import {
  fetchMonthlySummary,
  runM4,
} from "@/lib/api";
import type { M4Result } from "@/lib/types";
import {
  formatEuro,
  formatNumber,
} from "@/lib/format";
import { useAnalytic } from "@/hooks/use-analytic";
import { ErrorNote } from "@/components/error-note";
import { StatCard, StatGrid } from "@/components/stat-card";
import { Card, CardContent } from "@/components/ui/card";


/* ── 2. the arrival night: limit and walks ──────────────────── */

export function ArrivalNightCard({ hotel, night }: { hotel: string; night?: string }) {
  const [picked, setArrival] = useState(addIsoDays(DATA_TODAY, 7));
  const arrival = night ?? picked;
  const { month, cutoff, valid: validArrival } = arrivalTiming(arrival);
  const [walkMultiple, setWalkMultiple] = useState(WALK_COST_DEFAULT);
  const monthly = useAnalytic(hotel, hotel !== "", fetchMonthlySummary);
  const monthRate = monthly.data?.rows.find((r) => r.month === month)?.avg_adr ?? null;
  const [result, setResult] = useState<M4Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const callKey = `${hotel}|${month}|${cutoff}|${walkMultiple}`;
  const [answeredKey, setAnsweredKey] = useState("");
  const stale = loading || answeredKey !== callKey;
  const requestId = useRef(0);

  async function check() {
    setLoading(true);
    setError(null);
    const mine = ++requestId.current;
    try {
      const data = await runM4({ hotel, month, cutoff, walk_cost_multiple: walkMultiple });
      if (mine !== requestId.current) return;
      setResult(data);
      setAnsweredKey(callKey);
    } catch (e) {
      if (mine !== requestId.current) return;
      setResult(null);
      setError(e instanceof Error ? e.message : "Could not get the answer. Try again.");
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (hotel === "" || !validArrival) return;
    const timer = setTimeout(check, 400);
    return () => clearTimeout(timer);
    // check only reads the values in callKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callKey, validArrival]);

  const walks = result ? Number(result.expected_walks) : 0;

  return (
    <div className="space-y-4">

      <Card className={cn("transition-opacity duration-300", stale && result && "opacity-60")}>
        <CardContent>
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl border bg-muted/40 px-5 py-4">
                <p className="text-[13px] text-muted-foreground">
                  Stop taking bookings at
                </p>
                <p className="mt-0.5 text-[56px] font-semibold leading-none tracking-tight tabular-nums text-primary">
                  {formatNumber(result.B_star)}
                </p>
                <p className="mt-2 text-[14px] text-foreground/80">
                  {formatNumber(result.overbooking_level)} more than the{" "}
                  {formatNumber(result.capacity)} rooms.
                </p>
              </div>
              <StatGrid cols={3}>
                <StatCard
                  label="Nights a guest must be moved"
                  value={`about ${Math.max(0, Math.round(result.p_walk_at_least_one * 10))} in 10`}
                  sub="of nights booked up to this limit"
                />
                <StatCard
                  label="Guests to move"
                  value={`about ${Math.max(0, Math.round(walks * 10))} in 10 nights`}
                  sub="if every night is booked to the limit"
                />
                <StatCard
                  label="Cost per moved guest"
                  value={formatEuro(result.walk_cost, { decimals: 2 })}
                  sub="room elsewhere, transport, goodwill"
                />
              </StatGrid>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Pick the arrival night — the answer appears here.
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3">
          {night ? null : <ArrivalNightField id="ops-night" arrival={arrival} onChange={setArrival} />}
          <div className="rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
            <WalkCostField
              multiple={walkMultiple}
              onChange={setWalkMultiple}
              rate={monthRate}
            />
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}
