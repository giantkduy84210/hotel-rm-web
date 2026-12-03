"use client";

import { useCallback, useMemo, useState } from "react";
import { CalendarRange, Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import { fetchM3Context, runM3 } from "@/lib/api";
import type { M3Context, M3Offer, M3Params, M3Result } from "@/lib/types";
import { formatEuro, formatDate, formatDateShort, formatNumber, isoToDate } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { AdornedInput } from "@/components/adorned-input";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { StaleResultNote } from "@/components/stale-result-note";
import { ChartSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/loading";
import { M3BidPriceChart } from "@/components/charts/m3-bid-price-chart";
import { Badge } from "@/components/ui/badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* Default offers: A and D have observed capacity at both hotels (H1 K_A=141,
   K_D=64; H2 K_A=217, K_D=63), so the demo is decided by price/capacity, not
   by an impossible room type. The window is derived from these offers. */
const DEFAULT_START = "2017-01-09";
const LAST_NIGHT = "2017-08-31";

const DEFAULT_OFFERS: M3Offer[] = [
  { arrival: "2017-01-09", nights: 5, rooms: 12, room_type: "A", rate: 55 },
  { arrival: "2017-01-12", nights: 3, rooms: 15, room_type: "A", rate: 50 },
  { arrival: "2017-01-11", nights: 4, rooms: 25, room_type: "D", rate: 40 },
  { arrival: "2017-01-09", nights: 6, rooms: 40, room_type: "D", rate: 35 },
];

function newOffer(start: string, type = "A"): M3Offer {
  return { arrival: start, nights: 2, rooms: 10, room_type: type, rate: 45 };
}

/** Add whole days to a YYYY-MM-DD string without timezone drift. */
function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;
}

function nightsBetween(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  return Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
}

/** Compact window label: "9–14 Jan 2017". */
function windowLabel(start: string, end: string): string | null {
  const s = isoToDate(start);
  const e = isoToDate(end);
  if (!s || !e) return null;
  const month = new Intl.DateTimeFormat("en", { month: "short" });
  const day = new Intl.DateTimeFormat("en", { day: "numeric" });
  const year = new Intl.DateTimeFormat("en", { year: "numeric" });
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${day.format(s)}–${day.format(e)} ${month.format(e)} ${year.format(e)}`;
  }
  return `${formatDateShort(start)} – ${formatDateShort(end)}`;
}

export function M3Allocation() {
  const { hotel, hydrated } = useSelectedHotel();

  const [offers, setOffers] = useState<M3Offer[]>(DEFAULT_OFFERS);

  const [lastRun, setLastRun] = useState<M3Result | null>(null);
  const [lastRunParams, setLastRunParams] = useState<M3Params | null>(null);

  // Keep the old result visible when an input changes, but mark it stale.
  const result = lastRun;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* The LP window is not an independent input: every offer must fit inside
     it, and nights with no offer only add constant non-group revenue. Derive
     it from the offers instead of asking the manager for two dates. */
  const windowStart = useMemo(
    () => (offers.length ? [...offers.map((o) => o.arrival)].sort()[0] : null),
    [offers],
  );
  const windowEnd = useMemo(
    () =>
      offers.length
        ? offers
            .map((o) => addDays(o.arrival, o.nights - 1))
            .sort()
            .at(-1) ?? null
        : null,
    [offers],
  );

  const currentParams = useMemo<M3Params>(
    () => ({
      hotel,
      start_date: windowStart ?? "",
      end_date: windowEnd ?? "",
      offers,
    }),
    [hotel, windowStart, windowEnd, offers],
  );

  const inputsDirty =
    lastRunParams != null &&
    JSON.stringify(lastRunParams) !== JSON.stringify(currentParams);

  /* Warehouse inputs the model will use for the derived window. */
  const contextFetcher = useCallback(
    (h: string) =>
      windowStart && windowEnd
        ? fetchM3Context(h, windowStart, windowEnd)
        : Promise.resolve(null),
    [windowStart, windowEnd],
  );
  const contextState = useAnalytic<M3Context | null>(
    hotel,
    hydrated,
    contextFetcher,
  );
  const context = contextState.data;
  const contextLoading = contextState.loading;
  const contextError = contextState.error;

  const availableTypes = context?.room_types ?? [];
  const typeCapacity = (type: string) =>
    availableTypes.find((t) => t.type === type)?.capacity ?? null;
  const maxRoomsFor = (type: string) =>
    Math.max(1, Math.min(context?.capacity ?? 226, typeCapacity(type) ?? 226));
  const maxNightsFor = (arrival: string) =>
    Math.max(1, Math.min(30, nightsBetween(arrival, LAST_NIGHT)));

  const updateOffer = (index: number, patch: Partial<M3Offer>) => {
    setOffers((prev) =>
      prev.map((offer, i) => (i === index ? { ...offer, ...patch } : offer)),
    );
  };

  /* Keep every edit inside the derived window and the type's capacity. */
  const changeArrival = (index: number, value: string) => {
    const arrival = value > LAST_NIGHT || !value ? LAST_NIGHT : value;
    setOffers((prev) =>
      prev.map((offer, i) =>
        i === index
          ? {
              ...offer,
              arrival,
              nights: Math.min(offer.nights, maxNightsFor(arrival)),
            }
          : offer,
      ),
    );
  };
  const changeType = (index: number, type: string) => {
    setOffers((prev) =>
      prev.map((offer, i) =>
        i === index
          ? {
              ...offer,
              room_type: type,
              rooms: Math.min(offer.rooms, maxRoomsFor(type)),
            }
          : offer,
      ),
    );
  };

  /* Period chip above the offers — nights, live from the derived window. */
  const windowInfo = useMemo(() => {
    if (!windowStart || !windowEnd) return null;
    return {
      label: windowLabel(windowStart, windowEnd),
      nights: nightsBetween(windowStart, windowEnd),
    };
  }, [windowStart, windowEnd]);

  const run = () => {
    if (!windowStart || !windowEnd) {
      setError("Add at least one offer before comparing them.");
      return;
    }
    setRunning(true);
    setError(null);
    const params = currentParams;
    runM3(params)
      .then((data) => {
        setLastRun(data);
        setLastRunParams(params);
        setRunning(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Model run failed.");
        setLastRun(null);
        setLastRunParams(null);
        setRunning(false);
      });
  };

  const validWindow =
    offers.length > 0 &&
    offers.every(
      (o) =>
        o.nights >= 1 &&
        o.arrival <= LAST_NIGHT &&
        addDays(o.arrival, o.nights - 1) <= LAST_NIGHT,
    );

  /* The LP objective is the whole window's revenue: forecast non-group
     revenue plus the offers it accepts. Split it so the headline cannot be
     mistaken for the accepted offers alone. */
  const acceptedRevenue =
    result?.offers
      .filter((o) => o.accepted)
      .reduce((sum, o) => sum + o.revenue, 0) ?? 0;
  const transientRevenue = result
    ? result.optimal_revenue - acceptedRevenue
    : 0;

  /* Flat if every type's bid price is the same on every night of the
     window — then the copy can say so without naming a month. */
  const flatBidPrices = useMemo(() => {
    const byType = new Map<string, number[]>();
    for (const b of result?.bid_prices ?? []) {
      const values = byType.get(b.room_type) ?? [];
      values.push(b.bid_price);
      byType.set(b.room_type, values);
    }
    if (byType.size === 0) return true;
    return [...byType.values()].every(
      (values) => Math.max(...values) - Math.min(...values) < 0.01,
    );
  }, [result]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      {/* ── Control panel ────────────────────────────────────────── */}
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Allocation setup</CardTitle>
          <CardDescription>Which offers should we take?</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">
              Allocation window
            </Label>
            {windowInfo && windowInfo.label ? (
              <div
                className="flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] text-muted-foreground"
                title="Set automatically from the offers' arrival and check-out dates."
              >
                <CalendarRange className="size-3.5 shrink-0 text-primary" />
                <span className="whitespace-nowrap">{windowInfo.label}</span>
                <span aria-hidden="true" className="text-muted-foreground/50">
                  ·
                </span>
                <span className="whitespace-nowrap tabular-nums">
                  {formatNumber(windowInfo.nights)} nights
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Add an offer to define the window.
              </p>
            )}
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex items-center justify-between">
              <Label>
                Offers
                <span className="ml-1.5 text-muted-foreground">
                  ({offers.length})
                </span>
              </Label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const seed = windowStart ?? DEFAULT_START;
                  const type = availableTypes[0]?.type ?? "A";
                  setOffers((prev) => [
                    ...prev,
                    {
                      ...newOffer(seed, type),
                      nights: Math.min(2, maxNightsFor(seed)),
                      rooms: Math.min(10, maxRoomsFor(type)),
                    },
                  ]);
                }}
              >
                <Plus className="size-3.5" />
                Add another offer
              </Button>
            </div>

            <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {offers.map((offer, i) => (
                <div
                  key={i}
                  className="rounded-lg border p-3"
                  data-testid={`offer-${i}`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Offer {i + 1}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Remove offer ${i + 1}`}
                      onClick={() =>
                        setOffers((prev) => prev.filter((_, j) => j !== i))
                      }
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11.5px] text-muted-foreground" htmlFor={`offer-arrival-${i}`}>
                        Arrival
                      </Label>
                      <Input
                        id={`offer-arrival-${i}`}
                        type="date"
                        value={offer.arrival}
                        min="2015-10-01"
                        max={LAST_NIGHT}
                        onChange={(e) => changeArrival(i, e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px] text-muted-foreground" htmlFor={`offer-nights-${i}`}>
                        Nights
                      </Label>
                      <Input
                        id={`offer-nights-${i}`}
                        type="number"
                        min={1}
                        max={maxNightsFor(offer.arrival)}
                        value={offer.nights}
                        onChange={(e) =>
                          updateOffer(i, {
                            nights: Math.min(
                              maxNightsFor(offer.arrival),
                              Math.max(1, Number(e.target.value) || 1),
                            ),
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px] text-muted-foreground" htmlFor={`offer-rooms-${i}`}>
                        Rooms
                      </Label>
                      <Input
                        id={`offer-rooms-${i}`}
                        type="number"
                        min={1}
                        max={maxRoomsFor(offer.room_type)}
                        title={`Up to ${maxRoomsFor(offer.room_type)} rooms of type ${offer.room_type}`}
                        value={offer.rooms}
                        onChange={(e) =>
                          updateOffer(i, {
                            rooms: Math.min(
                              maxRoomsFor(offer.room_type),
                              Math.max(1, Number(e.target.value) || 1),
                            ),
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px] text-muted-foreground" htmlFor={`offer-rate-${i}`}>
                        Rate
                      </Label>
                      <AdornedInput
                        id={`offer-rate-${i}`}
                        adornment="€"
                        type="number"
                        min={1}
                        max={1000}
                        value={offer.rate}
                        onChange={(e) =>
                          updateOffer(i, {
                            rate: Math.min(
                              1000,
                              Math.max(1, Number(e.target.value) || 1),
                            ),
                          })
                        }
                      />
                      <p className="text-[10.5px] leading-tight text-muted-foreground">
                        per room, per night
                      </p>
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-[11.5px] text-muted-foreground">Room type</Label>
                      <Select
                        value={offer.room_type}
                        items={Object.fromEntries(
                          (availableTypes.length
                            ? availableTypes.map((t) => t.type)
                            : ["A", "D"]
                          ).map((t) => [t, `Type ${t}`]),
                        )}
                        onValueChange={(v) => changeType(i, String(v))}
                      >
                        <SelectTrigger className="w-full" size="sm" aria-label={`Room type offer ${i + 1}`}>
                          <SelectValue placeholder="Type" />
                        </SelectTrigger>
                        <SelectContent>
                          {(availableTypes.length
                            ? availableTypes.map((t) => t.type)
                            : ["A", "D"]
                          ).map((t) => (
                            <SelectItem key={t} value={t}>
                              Type {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <p className="mt-2.5 border-t pt-2 text-[11.5px] text-muted-foreground">
                    <span className="font-medium tabular-nums text-foreground">
                      {formatNumber(offer.rooms * offer.nights)}
                    </span>{" "}
                    room-nights ·{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {formatEuro(offer.rooms * offer.nights * offer.rate)}
                    </span>{" "}
                    total
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Read-only warehouse inputs for the derived window. */}
          <div className="space-y-2 border-t pt-5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs text-muted-foreground">
                Model inputs (read-only)
              </Label>
              {contextLoading ? (
                <RefreshCw className="size-3.5 animate-spin text-muted-foreground" />
              ) : null}
            </div>
            {contextError ? (
              <p className="text-xs font-medium text-warn-ink">
                Model inputs unavailable — the run still computes them on the
                server.
              </p>
            ) : context ? (
              <>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-muted-foreground">Capacity</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatNumber(context.capacity)} rooms
                  </span>
                </div>
                <div className="max-h-64 overflow-y-auto rounded-lg border">
                  <Table scrollLabel="Non-group rates by room type">
                    <TableHeader className="sticky top-0 z-10 bg-card">
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">
                          Non-group rate
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {context.room_types.map((t) => {
                        const vals = t.rates
                          .map((r) => r.rate)
                          .filter((v): v is number => v != null);
                        const rateLabel =
                          vals.length === 0
                            ? "—"
                            : vals.length === 1
                              ? formatEuro(vals[0], { decimals: 2 })
                              : `${formatEuro(Math.min(...vals), {
                                  decimals: 2,
                                })}–${formatEuro(Math.max(...vals), {
                                  decimals: 2,
                                })}`;
                        return (
                          <TableRow key={t.type}>
                            <TableCell className="font-medium">
                              Type {t.type}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {rateLabel}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Forecast demand (rooms)
                  </p>
                  <div className="grid grid-cols-3 gap-x-3 gap-y-1">
                    {context.nights.map((n) => (
                      <div
                        key={n.date}
                        className="flex items-baseline justify-between gap-1 text-[11px]"
                      >
                        <span className="text-muted-foreground">
                          {formatDateShort(n.date)}
                        </span>
                        <span className="font-medium tabular-nums text-foreground">
                          {formatNumber(n.demand_bound)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Loading…</p>
            )}
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={running || !hydrated || !validWindow}
          >
            {running ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {running ? "Comparing offers…" : "Find the best mix"}
          </Button>
          {!validWindow ? (
            <p className="text-xs text-muted-foreground">
              Add at least one offer that fits inside the data window.
            </p>
          ) : null}

          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── Results ──────────────────────────────────────────────── */}
      <div className="space-y-4">
        {!result && !running ? (
          <div className="rounded-xl border border-dashed bg-card p-6">
            <p className="text-sm font-medium text-foreground">
              No allocation yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter offers and press Find the best mix.
            </p>
          </div>
        ) : null}

        {running ? (
          <>
            <StatGridSkeleton cells={3} />
            <TableSkeleton rows={5} />
            <ChartSkeleton height={300} />
          </>
        ) : null}

        {!running && result && inputsDirty ? <StaleResultNote /> : null}
        {!running && result ? (
          <ResultWarnings warnings={result.warnings} />
        ) : null}

        {!running && result ? (
          <>
            <StatGrid cols={3}>
              <StatCard
                label="Window"
                value={`${formatDateShort(result.window[0])} – ${formatDateShort(result.window[1])}`}
                sub={`${formatNumber(
                  nightsBetween(result.window[0], result.window[1]),
                )} nights`}
              />
              <StatCard
                label="Offers accepted"
                value={`${result.offers.filter((o) => o.accepted).length} of ${result.offers.length}`}
                sub="Best combination of your offers"
              />
              <StatCard
                label="Revenue"
                value={formatEuro(result.optimal_revenue)}
                dominant
                sub={
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-4">
                      <span>Non-group guests</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatEuro(transientRevenue)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span>Accepted offers</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatEuro(acceptedRevenue)}
                      </span>
                    </div>
                  </div>
                }
              />
            </StatGrid>

            <Card>
              <CardHeader>
                <CardTitle>Offer decisions</CardTitle>
              </CardHeader>
              <CardContent>
                <Table scrollLabel="Offer decisions table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Offer</TableHead>
                      <TableHead>Arrival</TableHead>
                      <TableHead className="text-right">Nights</TableHead>
                      <TableHead className="text-right">Rooms</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right">Offer value</TableHead>
                      <TableHead className="text-right">Decision</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.offers.map((row, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums">#{i + 1}</TableCell>
                        <TableCell className="tabular-nums">{formatDate(row.offer.arrival)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(row.offer.nights)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(row.offer.rooms)}
                        </TableCell>
                        <TableCell>{row.offer.room_type}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEuro(row.offer.rate, { decimals: 2 })}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEuro(row.revenue)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant={row.accepted ? "success" : "destructive"}>
                            {row.accepted ? "Accepted" : "Rejected"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  Minimum worthwhile rate, by night
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] font-medium leading-none text-muted-foreground"
                            aria-label="What the minimum worthwhile rate includes"
                          >
                            i
                          </button>
                        }
                      />
                      <TooltipContent
                        side="top"
                        className="max-w-[280px] text-xs leading-relaxed"
                      >
                        The revenue lost elsewhere when one more room of this
                        type is sold on this date — the room-type and hotel
                        capacity constraints both contribute to it.
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </CardTitle>
                <CardDescription>
                  The least a room-night must earn to beat its next-best use.{" "}
                  {flatBidPrices
                    ? "Bid prices are flat across this window: each type's marginal room is valued at its non-group rate."
                    : "Bid prices vary by night as the rate card and capacity change across this window."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <M3BidPriceChart bidPrices={result.bid_prices} />
                <p className="mt-2 text-xs text-muted-foreground">
                  Only room types with a positive bid price appear; a missing
                  type has spare capacity in this window.
                </p>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
