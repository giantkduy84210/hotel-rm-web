"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchM3Latest, runM2, runM4 } from "@/lib/api";
import type { M2Result, M3LatestPlan, M4Result } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { MONTHS } from "@/lib/months";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { ErrorNote } from "@/components/error-note";
import { StatCard, StatGrid } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * The operations desk applies the plan; it never re-optimises.
 * - a group offer is negotiated against the model's breakeven rate,
 * - a request for a night is accepted only at or above that night's bid price,
 * - the arrival night works to the booking limit and its walk exposure.
 * Every number is read from the same registry the planning view uses.
 */
export function OperationsDesk() {
  const { hotel } = useSelectedHotel();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-[13px] leading-relaxed text-amber-900">
        The desk <span className="font-medium">applies</span> the plan. The
        floor comes from the allocation plan, the group breakeven from the
        group model, the limit from the overbooking model — nothing is
        re-optimised here.
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <GroupOfferCard hotel={hotel} />
        <ArrivalNightCard hotel={hotel} />
      </div>

      <NightlyFloorCard hotel={hotel} />
    </div>
  );
}

/* ── 1. a group offer at the desk ───────────────────────────── */

function GroupOfferCard({ hotel }: { hotel: string }) {
  const [arrival, setArrival] = useState("2017-08-15");
  const [nights, setNights] = useState(3);
  const [rooms, setRooms] = useState(25);
  const [rate, setRate] = useState(100);
  const [result, setResult] = useState<M2Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function check() {
    setLoading(true);
    setError(null);
    try {
      setResult(
        await runM2({
          hotel,
          arrival_date: arrival,
          nights,
          rooms,
          rate,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "The model call failed.");
    } finally {
      setLoading(false);
    }
  }

  const gap =
    result != null
      ? Math.abs(result.p_L - result.breakeven_rate)
      : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Group offer at the desk</CardTitle>
        <CardDescription>
          The negotiation line: what the block must pay per room-night before
          it is worth taking.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="ops-arrival" className="text-xs">
              Arrival
            </Label>
            <Input
              id="ops-arrival"
              type="date"
              value={arrival}
              onChange={(e) => setArrival(e.target.value)}
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ops-nights" className="text-xs">
              Nights
            </Label>
            <Input
              id="ops-nights"
              type="number"
              min={1}
              max={30}
              value={nights}
              onChange={(e) => setNights(Math.max(1, Number(e.target.value) || 1))}
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ops-rooms" className="text-xs">
              Rooms
            </Label>
            <Input
              id="ops-rooms"
              type="number"
              min={1}
              max={187}
              value={rooms}
              onChange={(e) => setRooms(Math.max(1, Number(e.target.value) || 1))}
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ops-rate" className="text-xs">
              Offered €
            </Label>
            <Input
              id="ops-rate"
              type="number"
              min={1}
              step={0.01}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value) || 0)}
              className="h-9"
            />
          </div>
        </div>

        <Button onClick={check} disabled={loading || hotel === ""}>
          {loading ? "Checking…" : "Check the offer"}
        </Button>

        {error ? <ErrorNote message={error} /> : null}

        {result ? (
          <div className="space-y-3">
            <div
              className={
                result.accept
                  ? "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2"
                  : "rounded-lg border border-red-200 bg-red-50 px-3 py-2"
              }
            >
              <p
                className={
                  result.accept
                    ? "text-sm font-semibold text-emerald-800"
                    : "text-sm font-semibold text-red-800"
                }
              >
                {result.accept ? "Accept the block" : "Decline or counter"}
              </p>
              <p className="mt-0.5 text-[12px] text-foreground/70">
                {result.accept
                  ? `At ${formatEuro(result.p_L, { decimals: 2 })} the block still beats holding the rooms; it stays profitable down to ${formatEuro(result.breakeven_rate, { decimals: 2 })}.`
                  : `At ${formatEuro(result.p_L, { decimals: 2 })} the block is ${formatEuro(gap, { decimals: 2 })} short. Counter at ${formatEuro(result.breakeven_rate, { decimals: 2 })} per room-night or decline.`}
              </p>
            </div>

            <StatGrid cols={3}>
              <StatCard
                label="Breakeven rate"
                value={formatEuro(result.breakeven_rate, { decimals: 2 })}
                sub={`${formatEuro(result.breakeven_rate * result.nights, { decimals: 2 })} per room over ${result.nights} nights`}
                dominant
              />
              <StatCard
                label="Change if accepted"
                value={formatEuro(result.delta_revenue, { signed: true })}
                sub={`over ${result.nights} nights, vs holding`}
                tone={result.accept ? "positive" : "negative"}
              />
              <StatCard
                label="Non-group rate"
                value={formatEuro(result.p_H, { decimals: 2 })}
                sub={`${result.month_name} benchmark`}
              />
            </StatGrid>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ── 2. the floor for a given night ─────────────────────────── */

function NightlyFloorCard({ hotel }: { hotel: string }) {
  const [plan, setPlan] = useState<M3LatestPlan | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [type, setType] = useState("");
  const [rate, setRate] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    fetchM3Latest(hotel)
      .then((p) => {
        if (cancelled) return;
        setPlan(p);
        if (p && p.bid_prices.length > 0) {
          const firstDate = p.bid_prices[0].date;
          setDate(firstDate);
          const firstType = p.bid_prices.find((b) => b.date === firstDate);
          setType(firstType?.room_type ?? "");
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setLoadError(e instanceof Error ? e.message : "Could not load the plan.");
      });
    return () => {
      cancelled = true;
    };
  }, [hotel]);

  const dates = useMemo(
    () => (plan ? [...new Set(plan.bid_prices.map((b) => b.date))] : []),
    [plan],
  );
  const types = useMemo(
    () =>
      plan
        ? [...new Set(plan.bid_prices.filter((b) => b.date === date).map((b) => b.room_type))]
        : [],
    [plan, date],
  );

  // Derive the type instead of writing it back in an effect: after a plan
  // change the previous type may no longer be priced on the chosen night.
  const effectiveType = types.includes(type) ? type : (types[0] ?? "");

  const bid = useMemo(
    () =>
      plan?.bid_prices.find(
        (b) => b.date === date && b.room_type === effectiveType,
      )?.bid_price ?? null,
    [plan, date, effectiveType],
  );

  const offered = Number(rate);
  const valid = rate !== "" && Number.isFinite(offered);
  const accept = bid != null && valid ? offered >= bid : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Minimum worthwhile rate, by night
        </CardTitle>
        <CardDescription>
          The bid price is the room-night&apos;s opportunity cost — accept a
          request only at or above it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadError ? <ErrorNote message={loadError} /> : null}

        {plan === undefined && !loadError ? (
          <p className="text-sm text-muted-foreground">Loading the plan…</p>
        ) : null}

        {plan === null ? (
          <p className="text-sm text-muted-foreground">
            No allocation plan has been logged for {hotel} yet. Run{" "}
            <span className="font-medium text-foreground">Allocation</span>{" "}
            first — the bid prices come from that plan.
          </p>
        ) : null}

        {plan ? (
          <>
            <p className="text-[12px] text-muted-foreground">
              Plan {plan.window?.[0]} → {plan.window?.[1]} ·{" "}
              {formatNumber(plan.bid_prices.length)} priced room-nights ·{" "}
              {plan.accepted_count}/{plan.offer_count} offers accepted
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ops-night" className="text-xs">
                  Night
                </Label>
                <Select value={date} onValueChange={(v) => setDate(v ?? "")}>
                  <SelectTrigger id="ops-night" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {dates.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ops-type" className="text-xs">
                  Room type
                </Label>
                <Select value={effectiveType} onValueChange={(v) => setType(v ?? "")}>
                  <SelectTrigger id="ops-type" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {types.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ops-offer" className="text-xs">
                  Request rate €
                </Label>
                <Input
                  id="ops-offer"
                  type="number"
                  min={0}
                  step={0.01}
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  placeholder={bid != null ? bid.toFixed(2) : "—"}
                  className="h-9"
                />
              </div>
            </div>

            <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p className="text-[12px] text-muted-foreground">
                  Bid price this night
                </p>
                <p className="text-xl font-semibold tabular-nums text-foreground">
                  {bid != null ? formatEuro(bid, { decimals: 2 }) : "—"}
                </p>
                {accept != null ? (
                  <p
                    className={
                      accept
                        ? "text-sm font-medium text-emerald-700"
                        : "text-sm font-medium text-red-700"
                    }
                  >
                    {accept ? "Accept" : "Reject"} —{" "}
                    {formatEuro(Math.abs(offered - (bid ?? 0)), {
                      decimals: 2,
                    })}{" "}
                    {accept ? "above" : "below"} the floor
                  </p>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Accepting below the bid price sells the room for less than the
                demand it displaces.
              </p>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-lg border">
              <table className="w-full text-left text-[12px]">
                <thead className="sticky top-0 bg-muted/80 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Night</th>
                    <th className="px-3 py-1.5 font-medium">Type</th>
                    <th className="px-3 py-1.5 text-right font-medium">
                      Bid price
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {plan.bid_prices.map((b) => (
                    <tr
                      key={`${b.date}-${b.room_type}`}
                      className="border-t border-border/60"
                    >
                      <td className="px-3 py-1.5 tabular-nums">{b.date}</td>
                      <td className="px-3 py-1.5">{b.room_type}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {formatEuro(b.bid_price, { decimals: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ── 3. the arrival night: limit and walks ──────────────────── */

function ArrivalNightCard({ hotel }: { hotel: string }) {
  const [month, setMonth] = useState(8);
  const [cutoff, setCutoff] = useState(7);
  const [result, setResult] = useState<M4Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function check() {
    setLoading(true);
    setError(null);
    try {
      setResult(await runM4({ hotel, month, cutoff }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The model call failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Arrival night</CardTitle>
        <CardDescription>
          The limit the front desk works to, and what exceeding it costs in
          walks.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ops-month" className="text-xs">
              Month
            </Label>
            <Select
              value={String(month)}
              onValueChange={(v) => { if (v != null) setMonth(Number(v)); }}
            >
              <SelectTrigger id="ops-month" className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m) => (
                  <SelectItem key={m.value} value={String(m.value)}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ops-cutoff" className="text-xs">
              Days before arrival
            </Label>
            <Input
              id="ops-cutoff"
              type="number"
              min={1}
              max={30}
              value={cutoff}
              onChange={(e) =>
                setCutoff(Math.min(30, Math.max(1, Number(e.target.value) || 1)))
              }
              className="h-9"
            />
          </div>
        </div>

        <Button onClick={check} disabled={loading || hotel === ""}>
          {loading ? "Checking…" : "Check the night"}
        </Button>

        {error ? <ErrorNote message={error} /> : null}

        {result ? (
          <div className="space-y-3">
            <StatGrid cols={2}>
              <StatCard
                label="Sell up to"
                value={`${formatNumber(result.B_star)} rooms`}
                sub={`${formatNumber(result.overbooking_level)} over capacity (${formatNumber(result.capacity)})`}
                dominant
              />
              <StatCard
                label="Chance of a walk"
                value={formatPercent(result.p_walk_at_least_one * 100, 1)}
                sub="at least one guest, at the limit"
              />
              <StatCard
                label="Expected walks"
                value={formatNumber(result.expected_walks)}
                sub="guests, at the limit"
              />
              <StatCard
                label="Walk cost"
                value={formatEuro(result.walk_cost, { decimals: 2 })}
                sub="per walked guest"
              />
            </StatGrid>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Sell to {formatNumber(result.B_star)} and stop. At that limit the
              model expects {formatNumber(result.expected_walks)} walked guests
              with probability{" "}
              {formatPercent(result.p_walk_at_least_one * 100, 1)}; each walk
              costs {formatEuro(result.walk_cost, { decimals: 2 })}.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
