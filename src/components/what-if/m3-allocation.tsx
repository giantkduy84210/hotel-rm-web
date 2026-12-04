"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, RefreshCw, Trash2, X } from "lucide-react";
import { MiniStepper } from "@/components/what-if/fields";
import { cn } from "cn";
import { fetchM3Context, runM3 } from "@/lib/api";
import type { M3Context, M3Offer, M3Params, M3Result } from "@/lib/types";
import { formatEuro, formatDateShort, formatNumber, isoToDate } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { AdornedInput } from "@/components/adorned-input";
import { StatCard, StatGrid } from "@/components/stat-card";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { StatGridSkeleton } from "@/components/loading";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/* Default offers: a mid-September week, when each hotel is busy enough that
   the offers compete (bid prices are positive on four nights) but not full.
   A and D have observed capacity at both hotels (H1 K_A=141, K_D=64; H2
   K_A=217, K_D=63), so the demo is decided by price, not by an impossible room
   type. The rates sit around each hotel's September non-group rates (H1 A 85,
   D 90; H2 A 109, D 131): the two high offers win, the two low ones lose. The
   window is derived from these offers. */
const DEFAULT_START = "2016-09-12";
const LAST_NIGHT = "2017-08-31";

const DEFAULT_OFFERS: Record<string, M3Offer[]> = {
  H1: [
    { arrival: "2016-09-12", nights: 5, rooms: 12, room_type: "A", rate: 95 },
    { arrival: "2016-09-15", nights: 3, rooms: 15, room_type: "A", rate: 70 },
    { arrival: "2016-09-14", nights: 4, rooms: 25, room_type: "D", rate: 105 },
    { arrival: "2016-09-12", nights: 6, rooms: 40, room_type: "D", rate: 65 },
  ],
  H2: [
    { arrival: "2016-09-12", nights: 5, rooms: 12, room_type: "A", rate: 120 },
    { arrival: "2016-09-15", nights: 3, rooms: 15, room_type: "A", rate: 85 },
    { arrival: "2016-09-14", nights: 4, rooms: 25, room_type: "D", rate: 155 },
    { arrival: "2016-09-12", nights: 6, rooms: 40, room_type: "D", rate: 100 },
  ],
};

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

  /* null = the manager has not edited the offers: show the selected hotel's
     preset (the hotel is read from storage after the first render, so the
     preset must follow it instead of being frozen at mount). */
  const [edited, setEdited] = useState<M3Offer[] | null>(null);
  const offers = edited ?? DEFAULT_OFFERS[hotel] ?? DEFAULT_OFFERS.H1;
  const setOffers = (update: (prev: M3Offer[]) => M3Offer[]) =>
    setEdited(update(offers));

  const [lastRun, setLastRun] = useState<M3Result | null>(null);
  const [lastRunParams, setLastRunParams] = useState<M3Params | null>(null);

  // Keep the old result visible when an input changes, but mark it stale.
  const result = lastRun;
  const [running, setRunning] = useState(false);
  /* bumps on every finished run so the verdict badges replay their pop-in */
  const [runSeq, setRunSeq] = useState(0);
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

  const requestId = useRef(0);
  const run = () => {
    if (!windowStart || !windowEnd) {
      setError("Add at least one offer before comparing them.");
      return;
    }
    setRunning(true);
    setError(null);
    const mine = ++requestId.current;
    const params = currentParams;
    runM3(params)
      .then((data) => {
        if (mine !== requestId.current) return;
        setLastRun(data);
        setLastRunParams(params);
        setRunSeq((n) => n + 1);
        setRunning(false);
      })
      .catch((err: unknown) => {
        if (mine !== requestId.current) return;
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



  /* The best mix follows every edit (short delay so typing a rate does not
     fire a run per keystroke). */
  useEffect(() => {
    if (!hydrated || !validWindow) return;
    const timer = setTimeout(run, 600);
    return () => clearTimeout(timer);
    // run only reads currentParams
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, validWindow, currentParams]);

  const typeList = (availableTypes.length ? availableTypes.map((t) => t.type) : ["A", "D"]);
  const stale = running || inputsDirty;
  const COLS =
    "lg:grid-cols-[minmax(150px,1.3fr)_120px_120px_92px_120px_minmax(96px,1fr)_104px_32px]";

  return (
    <div className="space-y-4">
      {/* ── Offers: edit here, the decision sits on the same row ── */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>
                Offers
                <span className="ml-1.5 font-normal text-muted-foreground">
                  ({offers.length})
                </span>
              </CardTitle>
              <CardDescription className="max-w-xl">
                Which offers should we take? Lowest rate is the least per
                room-night at which the whole offer is still worth taking.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              {windowInfo && windowInfo.label ? (
                <p
                  className="rounded-md border bg-muted/40 px-3 py-1.5 text-[13px] tabular-nums text-foreground"
                  title="Set automatically from the offers' arrival and check-out dates."
                >
                  <span className="text-muted-foreground">Window </span>
                  <b className="font-semibold">{windowInfo.label}</b>
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatNumber(windowInfo.nights)} nights
                  </span>
                </p>
              ) : null}
              <Button
                variant="outline"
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
                + Add offer
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-1">
          <div
            className={cn(
              "hidden gap-x-3 px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground lg:grid",
              COLS,
            )}
          >
            <span>Arrival</span>
            <span>Nights</span>
            <span>Rooms</span>
            <span>Type</span>
            <span>Rate per night</span>
            <span className="text-right">Lowest rate</span>
            <span className="text-right">Decision</span>
            <span />
          </div>

          {offers.map((offer, i) => {
            const row = result?.offers[i];
            const decided = row && !(inputsDirty && result.offers.length !== offers.length);
            return (
              <div
                key={i}
                data-testid={`offer-${i}`}
                className={cn(
                  "rounded-xl border p-3 transition-colors",
                  decided && !stale
                    ? row.accepted
                      ? "border-up/30 bg-up/[0.04]"
                      : "border-down/30 bg-down/[0.03]"
                    : "bg-muted/20",
                )}
              >
                <div className={cn("grid grid-cols-2 items-center gap-x-3 gap-y-2", COLS)}>
                  <Input
                    aria-label={`Arrival offer ${i + 1}`}
                    type="date"
                    value={offer.arrival}
                    min="2015-10-01"
                    max={LAST_NIGHT}
                    onChange={(e) => changeArrival(i, e.target.value)}
                    className="h-9 bg-background"
                  />
                  <MiniStepper
                    label={`Nights offer ${i + 1}`}
                    value={offer.nights}
                    min={1}
                    max={maxNightsFor(offer.arrival)}
                    onChange={(n) => updateOffer(i, { nights: n })}
                  />
                  <MiniStepper
                    label={`Rooms offer ${i + 1}`}
                    value={offer.rooms}
                    min={1}
                    max={maxRoomsFor(offer.room_type)}
                    onChange={(n) => updateOffer(i, { rooms: n })}
                  />
                  <Select
                    value={offer.room_type}
                    items={Object.fromEntries(typeList.map((t) => [t, `Type ${t}`]))}
                    onValueChange={(v) => changeType(i, String(v))}
                  >
                    <SelectTrigger className="w-full bg-background" size="sm" aria-label={`Room type offer ${i + 1}`}>
                      <SelectValue placeholder="Type" />
                    </SelectTrigger>
                    <SelectContent>
                      {typeList.map((t) => (
                        <SelectItem key={t} value={t}>
                          Type {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <AdornedInput
                    aria-label={`Rate offer ${i + 1}`}
                    adornment="€"
                    type="number"
                    min={1}
                    max={1000}
                    value={offer.rate}
                    onChange={(e) =>
                      updateOffer(i, {
                        rate: Math.min(1000, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className="[&_input]:h-9 [&_input]:bg-background [&_input]:font-semibold"
                  />
                  {running ? (
                    <span className="ml-auto h-5 w-16 animate-pulse rounded bg-muted" />
                  ) : (
                    <p
                      key={`rate-${runSeq}-${i}`}
                      style={{ animationDelay: `${i * 90}ms`, animationFillMode: "backwards" }}
                      className={cn(
                        "animate-in fade-in text-right text-[15px] font-semibold tabular-nums transition-opacity duration-300",
                        stale && "opacity-40",
                      )}
                    >
                      {row
                        ? row.min_rate == null
                          ? "Not possible"
                          : formatEuro(row.min_rate, { decimals: 2 })
                        : "—"}
                    </p>
                  )}
                  <div className={cn("text-right transition-opacity", stale && !running && "opacity-40")}>
                    {running ? (
                      <Badge variant="outline" className="gap-1.5 px-3 text-muted-foreground">
                        <Loader2 className="size-3 animate-spin" />
                        Deciding…
                      </Badge>
                    ) : row ? (
                      <Badge
                        key={`badge-${runSeq}-${i}`}
                        style={{ animationDelay: `${i * 120}ms`, animationFillMode: "backwards" }}
                        variant={row.accepted ? "success" : "destructive"}
                        className="animate-in zoom-in-50 fade-in gap-1 px-3 duration-300"
                      >
                        {row.accepted ? (
                          <Check className="size-3" />
                        ) : (
                          <X className="size-3" />
                        )}
                        {row.accepted ? "Accepted" : "Rejected"}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove offer ${i + 1}`}
                    className="justify-self-end"
                    onClick={() => setOffers((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatNumber(offer.rooms)} rooms × {formatNumber(offer.nights)} nights ={" "}
                  <b className="font-semibold tabular-nums text-foreground">
                    {formatNumber(offer.rooms * offer.nights)} room-nights
                  </b>{" "}
                  ·{" "}
                  <b className="font-semibold tabular-nums text-foreground">
                    {formatEuro(offer.rooms * offer.nights * offer.rate)}
                  </b>{" "}
                  total
                </p>
              </div>
            );
          })}

          {offers.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Add at least one offer that fits inside the data window.
            </p>
          ) : null}
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {/* ── The mix ─────────────────────────────────────────────── */}
      <div className="space-y-4">
        {running && !result ? <StatGridSkeleton cells={3} /> : null}
        {result ? <ResultWarnings warnings={result.warnings} /> : null}

        {result ? (
          <div className={cn("transition-opacity duration-300", running && "opacity-60")}>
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
                highlight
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
          </div>
        ) : null}

        <Card>
          <CardContent>
          {/* Read-only warehouse inputs for the derived window. */}
          <details className="group space-y-3 pt-0">
            <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-2 rounded-lg border bg-muted/50 px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted [&::-webkit-details-marker]:hidden">
              <span className="flex flex-col">
                <span>Model inputs</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Capacity, non-group rates and forecast demand — click to
                  show
                </span>
              </span>
              <span className="flex items-center gap-2">
                {contextLoading ? (
                  <RefreshCw className="size-3.5 animate-spin text-muted-foreground" />
                ) : null}
                <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
              </span>
            </summary>
            {contextError ? (
              <p className="text-xs font-medium text-warn-ink">
                Model inputs unavailable — the run still computes them on the
                server.
              </p>
            ) : context ? (
              <>
                <div className="grid gap-4 lg:grid-cols-[auto_1fr_1fr] lg:items-start">
                  <div className="rounded-lg border bg-muted/40 px-4 py-2.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Capacity
                    </p>
                    <p className="text-lg font-semibold tabular-nums text-foreground">
                      {formatNumber(context.capacity)}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        rooms
                      </span>
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Non-group rate per night
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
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
                          <div
                            key={t.type}
                            className="flex items-baseline justify-between gap-2 rounded-md border bg-card px-2.5 py-1.5"
                          >
                            <span className="text-xs font-semibold text-muted-foreground">
                              {t.type}
                            </span>
                            <span className="text-[13px] font-semibold tabular-nums text-foreground">
                              {rateLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Forecast demand (rooms per night)
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {context.nights.map((n) => {
                        const over = n.demand_bound > context.capacity;
                        return (
                          <div
                            key={n.date}
                            title={over ? "Above hotel capacity" : undefined}
                            className={cn(
                              "rounded-md border px-2.5 py-1.5",
                              over
                                ? "border-amber-400/60 bg-amber-500/10"
                                : "bg-card",
                            )}
                          >
                            <p className="text-[11px] text-muted-foreground">
                              {formatDateShort(n.date)}
                            </p>
                            <p
                              className={cn(
                                "text-[15px] font-semibold tabular-nums",
                                over ? "text-warn-ink" : "text-foreground",
                              )}
                            >
                              {formatNumber(n.demand_bound)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    {context.nights.some(
                      (n) => n.demand_bound > context.capacity,
                    ) ? (
                      <p className="text-[11px] text-muted-foreground">
                        Amber = demand above capacity.
                      </p>
                    ) : null}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Loading…</p>
            )}
          </details>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
