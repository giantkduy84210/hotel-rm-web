"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchM3Context, fetchM3Latest, runM2, runM4 } from "@/lib/api";
import type {
  M2Result,
  M3Context,
  M3LatestPlan,
  M4Result,
} from "@/lib/types";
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

const MONTH_ABBR = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** "2017-08-07" → "7 Aug" without going through a timezone. */
function dayLabel(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTH_ABBR[m - 1]}`;
}

/**
 * The operations desk applies the plan; it never re-optimises.
 * Each card is written as the sentence the person at the desk needs:
 * take it / quote this number / stop at this limit.
 */
export function OperationsDesk() {
  const { hotel } = useSelectedHotel();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-[13px] leading-relaxed text-amber-900">
        The desk <span className="font-medium">applies</span> the plan: the
        floor comes from the allocation plan, the group line from the group
        model, the limit from the overbooking model. Nothing is re-optimised
        here.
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
    result != null ? Math.abs(result.p_L - result.breakeven_rate) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Group offer</CardTitle>
        <CardDescription>
          What the block must pay per room-night to be worth more than the
          rooms it takes.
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
              Offered € / room-night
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
                  ? "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5"
                  : "rounded-lg border border-red-200 bg-red-50 px-3 py-2.5"
              }
            >
              <p
                className={
                  result.accept
                    ? "text-base font-semibold text-emerald-800"
                    : "text-base font-semibold text-red-800"
                }
              >
                {result.accept ? "Take the block" : "Counter or decline"}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-foreground/80">
                {result.accept
                  ? `The block stays profitable down to ${formatEuro(result.breakeven_rate, { decimals: 2 })} per room-night; at ${formatEuro(result.p_L, { decimals: 2 })} it is above that line.`
                  : `${formatEuro(result.p_L, { decimals: 2 })} is ${formatEuro(gap, { decimals: 2 })} below the line.`}
              </p>
              <p className="mt-2 text-[13px] font-medium text-foreground">
                {result.accept
                  ? "At the desk: accept it."
                  : `At the desk: “We can do ${formatEuro(result.breakeven_rate, { decimals: 2 })} per room-night, not ${formatEuro(result.p_L, { decimals: 2 })}.”`}
              </p>
            </div>

            <StatGrid cols={3}>
              <StatCard
                label="Breakeven rate"
                value={formatEuro(result.breakeven_rate, { decimals: 2 })}
                sub={`per room-night; ${formatEuro(result.breakeven_rate * result.nights, { decimals: 2 })} per room for ${result.nights} nights`}
                dominant
              />
              <StatCard
                label={result.accept ? "Better than holding" : "Worse than holding"}
                value={formatEuro(Math.abs(result.delta_revenue), { decimals: 0 })}
                sub={`over ${result.nights} nights`}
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

/* ── 2. one request against the night's floor ───────────────── */

function NightlyFloorCard({ hotel }: { hotel: string }) {
  const [plan, setPlan] = useState<M3LatestPlan | null | undefined>(undefined);
  const [context, setContext] = useState<M3Context | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [type, setType] = useState("");
  const [rooms, setRooms] = useState(1);
  const [rate, setRate] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    fetchM3Latest(hotel)
      .then((p) => {
        if (cancelled) return;
        setPlan(p);
        if (p && p.bid_prices.length > 0) {
          const first = p.bid_prices[0];
          setDate(first.date);
          setType(first.room_type);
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

  // The forecast for the plan's nights explains why the floor sits where it
  // does; it is context, not a second model call for the request itself.
  useEffect(() => {
    if (!plan?.window) return;
    let cancelled = false;
    fetchM3Context(hotel, plan.window[0], plan.window[1])
      .then((c) => {
        if (!cancelled) setContext(c);
      })
      .catch(() => {
        /* context is explanatory only; the card works without it */
      });
    return () => {
      cancelled = true;
    };
  }, [hotel, plan]);

  const dates = useMemo(
    () => (plan ? [...new Set(plan.bid_prices.map((b) => b.date))] : []),
    [plan],
  );
  const types = useMemo(
    () =>
      plan
        ? [
            ...new Set(
              plan.bid_prices
                .filter((b) => b.date === date)
                .map((b) => b.room_type),
            ),
          ]
        : [],
    [plan, date],
  );
  const allTypes = useMemo(
    () => (plan ? [...new Set(plan.bid_prices.map((b) => b.room_type))] : []),
    [plan],
  );
  const floorByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of plan?.bid_prices ?? []) {
      map.set(`${b.date}|${b.room_type}`, b.bid_price);
    }
    return map;
  }, [plan]);

  // Derive the type instead of writing it back in an effect: after a plan
  // change the previous type may not be priced on the chosen night.
  const effectiveType = types.includes(type) ? type : (types[0] ?? "");
  const floor = floorByKey.get(`${date}|${effectiveType}`) ?? null;

  const offered = Number(rate);
  const valid = rate !== "" && Number.isFinite(offered);
  const perRoom = floor != null && valid ? offered - floor : null;
  const total = perRoom != null ? perRoom * rooms : null;
  const accept = perRoom != null ? perRoom >= 0 : null;

  const ctxNight = context?.nights.find((n) => n.date === date) ?? null;
  const capacity = context?.capacity ?? null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Check a request</CardTitle>
        <CardDescription>
          Answer the question at the desk: take this booking, or quote the
          floor.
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
            first — the floors come from that plan.
          </p>
        ) : null}

        {plan ? (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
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
                        {dayLabel(d)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ops-type" className="text-xs">
                  Room type
                </Label>
                <Select
                  value={effectiveType}
                  onValueChange={(v) => setType(v ?? "")}
                >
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
                <Label htmlFor="ops-rooms-request" className="text-xs">
                  Rooms
                </Label>
                <Input
                  id="ops-rooms-request"
                  type="number"
                  min={1}
                  max={187}
                  value={rooms}
                  onChange={(e) =>
                    setRooms(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ops-offer" className="text-xs">
                  Rate offered €
                </Label>
                <Input
                  id="ops-offer"
                  type="number"
                  min={0}
                  step={0.01}
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  placeholder="per room-night"
                  className="h-9"
                />
              </div>
            </div>

            {/* The answer comes first; the floor is the only number it needs. */}
            <div
              className={
                accept == null
                  ? "rounded-lg border bg-muted/40 px-4 py-3"
                  : accept
                    ? "rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3"
                    : "rounded-lg border border-red-200 bg-red-50 px-4 py-3"
              }
            >
              {accept == null ? (
                <>
                  <p className="text-sm font-medium text-foreground">
                    What is the guest offering?
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-foreground/75">
                    The floor for {dayLabel(date)}, type {effectiveType} is{" "}
                    <span className="font-semibold text-foreground">
                      {floor != null
                        ? `${formatEuro(floor, { decimals: 2 })} per room-night`
                        : "not priced that night"}
                    </span>
                    . Enter the rate above to see whether to take it.
                  </p>
                </>
              ) : (
                <>
                  <p
                    className={
                      accept
                        ? "text-lg font-semibold text-emerald-800"
                        : "text-lg font-semibold text-red-800"
                    }
                  >
                    {accept ? "Take the booking" : "Too low — quote the floor"}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-foreground/80">
                    {accept
                      ? `${formatEuro(offered, { decimals: 2 })} is ${formatEuro(perRoom, { decimals: 2 })} above the floor${
                          rooms > 1
                            ? ` per room — ${formatEuro(total, { decimals: 2 })} in total`
                            : ""
                        }.`
                      : `${formatEuro(offered, { decimals: 2 })} is ${formatEuro(perRoom != null ? -perRoom : null, { decimals: 2 })} below the floor.`}
                  </p>
                  <p className="mt-2 text-[13px] font-medium text-foreground">
                    {accept
                      ? "At the desk: accept it."
                      : `At the desk: “The lowest we can do is ${formatEuro(floor, { decimals: 2 })} per room-night.”`}
                  </p>
                </>
              )}
            </div>

            {ctxNight ? (
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Why this floor: the plan prices the night against forecast
                demand — {formatNumber(ctxNight.demand_bound)} rooms sold
                {capacity != null
                  ? ` of ${formatNumber(capacity)} available`
                  : ""}
                . The fuller the house, the higher the floor.
              </p>
            ) : null}

            <details className="rounded-lg border">
              <summary className="cursor-pointer px-3 py-2 text-[12px] font-medium text-foreground select-none">
                All floors in this plan (
                {formatNumber(plan.bid_prices.length)} room-nights)
                {plan.window
                  ? ` · ${dayLabel(plan.window[0])} – ${dayLabel(plan.window[1])}`
                  : ""}
              </summary>
              <div className="max-h-72 overflow-auto border-t">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-muted/80 text-muted-foreground">
                    <tr>
                      <th className="px-2 py-1.5 font-medium">Night</th>
                      {allTypes.map((t) => (
                        <th
                          key={t}
                          className="px-2 py-1.5 text-right font-medium"
                        >
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dates.map((d) => (
                      <tr key={d} className="border-t border-border/60">
                        <td className="whitespace-nowrap px-2 py-1 tabular-nums">
                          {dayLabel(d)}
                        </td>
                        {allTypes.map((t) => {
                          const price = floorByKey.get(`${d}|${t}`);
                          const selected = d === date && t === effectiveType;
                          return (
                            <td key={t} className="p-0 text-right">
                              {price == null ? (
                                <span className="block px-2 py-1 text-muted-foreground/50">
                                  —
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDate(d);
                                    setType(t);
                                  }}
                                  aria-label={`Floor for ${dayLabel(d)}, type ${t}: ${formatEuro(price, { decimals: 2 })}`}
                                  className={
                                    selected
                                      ? "block w-full bg-primary/10 px-2 py-1 text-right font-semibold tabular-nums text-primary-ink"
                                      : "block w-full px-2 py-1 text-right tabular-nums hover:bg-muted"
                                  }
                                >
                                  {formatEuro(price, { decimals: 0 })}
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">
                Rounded to the euro in the grid. A floor is what the room is
                expected to earn from a later guest; taking less means the room
                was worth more unsold.
              </p>
            </details>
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
          How many bookings to take before walk risk costs more than the rooms
          earn.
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
              onValueChange={(v) => {
                if (v != null) setMonth(Number(v));
              }}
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
            <div className="rounded-lg border bg-muted/40 px-4 py-3">
              <p className="text-lg font-semibold text-foreground">
                Take bookings up to {formatNumber(result.B_star)}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-foreground/80">
                That is {formatNumber(result.overbooking_level)} over the{" "}
                {formatNumber(result.capacity)} rooms. If the house fills to
                that limit, expect {formatNumber(result.expected_walks)} walked{" "}
                {Number(result.expected_walks) === 1 ? "guest" : "guests"} —{" "}
                {formatPercent(result.p_walk_at_least_one * 100, 1)} chance of
                at least one — at{" "}
                {formatEuro(result.walk_cost, { decimals: 2 })} each.
              </p>
              <p className="mt-2 text-[13px] font-medium text-foreground">
                At the desk: stop at the limit; a walk is cheaper than an empty
                room.
              </p>
            </div>

            <StatGrid cols={2}>
              <StatCard
                label="Booking limit"
                value={`${formatNumber(result.B_star)} rooms`}
                sub={`capacity ${formatNumber(result.capacity)} + ${formatNumber(result.overbooking_level)} overbooking`}
              />
              <StatCard
                label="Walk risk at the limit"
                value={formatPercent(result.p_walk_at_least_one * 100, 1)}
                sub="at least one guest walked"
              />
              <StatCard
                label="Expected walks"
                value={formatNumber(result.expected_walks)}
                sub="guests, if we sell to the limit"
              />
              <StatCard
                label="Cost per walk"
                value={formatEuro(result.walk_cost, { decimals: 2 })}
                sub="rehousing the guest"
              />
            </StatGrid>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
