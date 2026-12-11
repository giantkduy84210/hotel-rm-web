"use client";

import { useEffect, useRef, useState } from "react";
import { ArrivalNightField, DATA_TODAY, addIsoDays, arrivalTiming } from "@/components/what-if/arrival-night-field";
import { WALK_COST_DEFAULT } from "@/components/what-if/walk-cost-field";
import { WalkCost } from "@/components/decision/walk-cost";
import { Answer, Facts, Waiting } from "@/components/decision/kit";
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
  const tenths = result ? Math.max(0, Math.round(result.p_walk_at_least_one * 10)) : 0;

  return (
    <div className="space-y-4">
      {night ? null : (
        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <ArrivalNightField id="ops-night" arrival={arrival} onChange={setArrival} />
        </div>
      )}
      {error ? <ErrorNote message={error} /> : null}
      {result ? (
        <>
          <Answer
            dim={stale}
            label="Stop taking bookings at"
            value={formatNumber(result.B_star)}
            unit="bookings"
            status={{
              tone: tenths >= 4 ? "warn" : "neutral",
              text: `${formatNumber(result.overbooking_level)} more than the ${formatNumber(result.capacity)} rooms`,
            }}
          >
            Then close sales for this night.
          </Answer>
          <Facts
            dim={stale}
            title="If the night is booked up to this limit"
            rows={[
              { label: "Chance a guest has to be moved", value: `about ${tenths} in 10`, tone: tenths >= 4 ? "warn" : undefined },
              { label: "If someone has to be moved", hint: "guests to place in another hotel", value: `usually about ${Math.max(1, Math.round(result.p_walk_at_least_one > 0 ? walks / result.p_walk_at_least_one : 0))}` },
              { label: "Cost per moved guest", hint: "room elsewhere, transport, goodwill", value: formatEuro(result.walk_cost, { decimals: 0 }) },
            ]}
          />
        </>
      ) : (
        <Waiting>Working out this night…</Waiting>
      )}
      <div className="rounded-2xl border bg-card p-5 shadow-card">
        <WalkCost multiple={walkMultiple} onChange={setWalkMultiple} rate={monthRate} />
      </div>
    </div>
  );
}
