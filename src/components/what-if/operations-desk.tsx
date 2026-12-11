"use client";

import { useEffect, useRef, useState } from "react";
import { ArrivalNightField, DATA_TODAY, addIsoDays, arrivalTiming } from "@/components/what-if/arrival-night-field";
import { WalkCostField, WALK_COST_DEFAULT } from "@/components/what-if/walk-cost-field";
import { GroupQuote } from "@/components/what-if/group-quote";
import { cn } from "cn";
import {
  fetchMonthlySummary,
  runM4,
} from "@/lib/api";
import type {
  Hotel,
  M4Result,
} from "@/lib/types";
import {
  formatEuro,
  formatNumber,
} from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { ErrorNote } from "@/components/error-note";
import { StatCard, StatGrid } from "@/components/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * The operations desk applies the models with their default assumptions.
 * Each card is written as the sentence the person at the desk needs:
 * take it / quote this number / stop at this limit.
 */
export function OperationsDesk({ hotels }: { hotels: Hotel[] }) {
  const { hotel } = useSelectedHotel();

  return (
    <Tabs defaultValue="group">
      <TabsList className="max-w-full overflow-x-auto">
        <TabsTrigger value="group">Group quote</TabsTrigger>
        <TabsTrigger value="arrival">Arrival night</TabsTrigger>
      </TabsList>
      <TabsContent value="group" className="mt-4">
        <GroupQuote hotels={hotels} />
      </TabsContent>
      <TabsContent value="arrival" className="mt-4">
        <ArrivalNightCard hotel={hotel} />
      </TabsContent>
    </Tabs>
  );
}

/** The decision, set apart: a small label, then the one line to act on. */
function YourAnswer({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/[0.06] px-5 py-4">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary-ink">
        Your answer
      </p>
      <p className="mt-1 text-xl font-semibold leading-snug text-foreground">
        {children}
      </p>
    </div>
  );
}

/* ── 2. the arrival night: limit and walks ──────────────────── */

function ArrivalNightCard({ hotel }: { hotel: string }) {
  const [arrival, setArrival] = useState(addIsoDays(DATA_TODAY, 7));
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
      setError(e instanceof Error ? e.message : "The model call failed.");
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
      <Card>
        <CardContent className="space-y-3">
          <ArrivalNightField id="ops-night" arrival={arrival} onChange={setArrival} />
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
              <YourAnswer>
                Sell up to {formatNumber(result.B_star)}, then stop.
              </YourAnswer>
              <StatGrid cols={3}>
                <StatCard
                  label="Nights a guest must be moved"
                  value={`about ${Math.max(0, Math.round(result.p_walk_at_least_one * 10))} in 10`}
                  sub="of nights booked up to this limit"
                />
                <StatCard
                  label="Guests to move"
                  value={`about ${Math.max(0, Math.round(walks * 10))} per 10 nights`}
                  sub="when every night is booked to the limit"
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
    </div>
  );
}
