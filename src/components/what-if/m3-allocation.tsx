"use client";

import { useState } from "react";
import { Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import { runM3 } from "@/lib/api";
import type { Hotel, M3Offer, M3Result } from "@/lib/types";
import { formatEuro, formatDate, formatDateShort, formatNumber } from "@/lib/format";
import { ROOM_TYPES } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { LedgerCell, LedgerStrip } from "@/components/ledger";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading } from "@/components/section-heading";
import { ChartSkeleton, LedgerSkeleton, TableSkeleton } from "@/components/loading";
import { M3BidPriceChart } from "@/components/charts/m3-bid-price-chart";
import { Button } from "@/components/ui/button";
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
import { cn } from "cn";

const DEFAULT_OFFERS: M3Offer[] = [
  { arrival: "2017-08-07", nights: 5, rooms: 12, room_type: "A", rate: 108 },
  { arrival: "2017-08-08", nights: 3, rooms: 15, room_type: "A", rate: 95 },
  { arrival: "2017-08-09", nights: 4, rooms: 25, room_type: "B", rate: 82 },
  { arrival: "2017-08-07", nights: 6, rooms: 40, room_type: "B", rate: 70 },
];

function newOffer(): M3Offer {
  return { arrival: "2017-08-10", nights: 2, rooms: 10, room_type: "A", rate: 90 };
}

export function M3Allocation({ hotels }: { hotels: Hotel[] }) {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [startDate, setStartDate] = useState("2017-08-07");
  const [endDate, setEndDate] = useState("2017-08-13");
  const [offers, setOffers] = useState<M3Offer[]>(DEFAULT_OFFERS);

  const [lastRun, setLastRun] = useState<M3Result | null>(null);

  // Drop stale results when the hotel changes (derived at render time).
  const result = lastRun && lastRun.hotel === hotel ? lastRun : null;
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateOffer = (index: number, patch: Partial<M3Offer>) => {
    setOffers((prev) =>
      prev.map((offer, i) => (i === index ? { ...offer, ...patch } : offer)),
    );
  };

  const run = () => {
    setRunning(true);
    setError(null);
    runM3({ hotel, start_date: startDate, end_date: endDate, offers })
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

  const validWindow = startDate <= endDate && offers.length > 0;

  return (
    <div className="space-y-8">
      <SectionHeading
        number="03"
        title="Allocation"
        description="Mixed-integer LP over the window, with M1 forecasts as demand bounds — accepts the revenue-maximising offer set and prices every binding room-night"
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* ── Control rail ────────────────────────────────────── */}
        <aside className="desk-panel h-fit space-y-6 p-5">
          <div className="space-y-2">
            <Label className="text-[13px]">Hotel</Label>
            <HotelSelect hotels={hotels} value={hotel} onChange={setHotel} className="w-full" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="m3-start" className="text-[13px]">
                Start date
              </Label>
              <Input
                id="m3-start"
                type="date"
                value={startDate}
                min="2015-10-01"
                max="2017-08-31"
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="m3-end" className="text-[13px]">
                End date
              </Label>
              <Input
                id="m3-end"
                type="date"
                value={endDate}
                min={startDate}
                max="2017-08-31"
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-hairline pt-5">
            <div className="flex items-center justify-between">
              <Label className="text-[13px]">
                Offers
                <span className="ml-1.5 font-mono text-ink-secondary">
                  ({offers.length})
                </span>
              </Label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOffers((prev) => [...prev, newOffer()])}
              >
                <Plus className="size-3.5" />
                Add offer
              </Button>
            </div>

            <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {offers.map((offer, i) => (
                <div
                  key={i}
                  className="border border-hairline p-3"
                  data-testid={`offer-${i}`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="micro-label">Offer {i + 1}</span>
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
                      <Label className="text-[11.5px] text-ink-secondary" htmlFor={`offer-arrival-${i}`}>
                        Arrival
                      </Label>
                      <Input
                        id={`offer-arrival-${i}`}
                        type="date"
                        value={offer.arrival}
                        min={startDate}
                        max={endDate}
                        onChange={(e) =>
                          updateOffer(i, { arrival: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px] text-ink-secondary" htmlFor={`offer-nights-${i}`}>
                        Nights
                      </Label>
                      <Input
                        id={`offer-nights-${i}`}
                        type="number"
                        min={1}
                        max={30}
                        value={offer.nights}
                        onChange={(e) =>
                          updateOffer(i, { nights: Math.max(1, Number(e.target.value) || 1) })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px] text-ink-secondary" htmlFor={`offer-rooms-${i}`}>
                        Rooms
                      </Label>
                      <Input
                        id={`offer-rooms-${i}`}
                        type="number"
                        min={1}
                        max={200}
                        value={offer.rooms}
                        onChange={(e) =>
                          updateOffer(i, { rooms: Math.max(1, Number(e.target.value) || 1) })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px] text-ink-secondary" htmlFor={`offer-rate-${i}`}>
                        Rate €
                      </Label>
                      <Input
                        id={`offer-rate-${i}`}
                        type="number"
                        min={1}
                        max={1000}
                        value={offer.rate}
                        onChange={(e) =>
                          updateOffer(i, { rate: Math.max(1, Number(e.target.value) || 1) })
                        }
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-[11.5px] text-ink-secondary">Room type</Label>
                      <Select
                        value={offer.room_type}
                        onValueChange={(v) => updateOffer(i, { room_type: String(v) })}
                      >
                        <SelectTrigger className="w-full" size="sm" aria-label={`Room type offer ${i + 1}`}>
                          <SelectValue placeholder="Type" />
                        </SelectTrigger>
                        <SelectContent>
                          {ROOM_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                              Type {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Button
            variant="brass"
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
            {running ? "Solving LP…" : "Solve allocation"}
          </Button>
          {!validWindow ? (
            <p className="text-[12px] text-ink-secondary">
              Add at least one offer and make sure the end date is on or after the
              start date.
            </p>
          ) : null}

          {error ? <ErrorNote message={error} /> : null}
        </aside>

        {/* ── Results ───────────────────────────────────────────── */}
        <div className="space-y-10">
          {!result && !running ? (
            <div className="flex flex-col items-start gap-2 border-t border-hairline-strong pt-6">
              <p className="font-display text-[18px] font-medium text-ink">
                Competing offers go on the left
              </p>
              <p className="max-w-xl text-[13.5px] leading-relaxed text-ink-secondary">
                Enter the offers and press “Solve allocation”. M3 solves a
                mixed-integer LP that accepts the revenue-maximising offer set and
                reports the shadow price of every binding room-night (the bid
                price).
              </p>
            </div>
          ) : null}

          {running ? (
            <>
              <LedgerSkeleton cells={3} />
              <TableSkeleton rows={5} />
              <ChartSkeleton height={300} />
            </>
          ) : null}

          {result ? (
            <>
              <LedgerStrip cols={3}>
                <LedgerCell
                  label="Optimal revenue"
                  value={formatEuro(result.optimal_revenue)}
                  dominant
                  sub="Objective value Z* of the LP"
                  hint="The maximum total revenue achievable by accepting a subset of the offers — every other combination earns less."
                />
                <LedgerCell
                  label="Offers accepted"
                  value={`${result.offers.filter((o) => o.accepted).length} of ${result.offers.length}`}
                  sub="Accepted set of group requests"
                  hint="Which competing group requests the LP accepted — the revenue-maximising combination given capacity."
                />
                <LedgerCell
                  label="Window"
                  value={`${formatDateShort(result.window[0])} – ${formatDateShort(result.window[1])}`}
                  sub={`${result.hotel} · ${formatNumber(
                    (new Date(result.window[1]).getTime() -
                      new Date(result.window[0]).getTime()) /
                      86_400_000 +
                    1,
                  )} nights`}
                  hint="The stay window the offers compete over."
                />
              </LedgerStrip>

              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-ink">
                  Offer decisions
                </h3>
                <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
                  The LP accepted the revenue-maximising subset of group requests
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Offer</TableHead>
                      <TableHead>Arrival</TableHead>
                      <TableHead className="text-right">Nights</TableHead>
                      <TableHead className="text-right">Rooms</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                      <TableHead className="text-right">Decision</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.offers.map((row, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono">#{i + 1}</TableCell>
                        <TableCell className="font-mono">{formatDate(row.offer.arrival)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatNumber(row.offer.nights)}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatNumber(row.offer.rooms)}
                        </TableCell>
                        <TableCell className="font-mono">{row.offer.room_type}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatEuro(row.offer.rate, { decimals: 2 })}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatEuro(row.revenue)}
                        </TableCell>
                        <TableCell className="text-right">
                          <span
                            className={cn(
                              "font-mono text-[11px] font-medium tracking-[0.04em]",
                              row.accepted ? "text-up" : "text-ink-muted",
                            )}
                          >
                            {row.accepted ? "● ACCEPTED" : "○ REJECTED"}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-ink">
                  Bid prices by night
                </h3>
                <p className="mb-4 mt-1 text-[13px] text-ink-secondary">
                  Shadow price of each binding capacity constraint — the marginal
                  value of one more room-night
                </p>
                <M3BidPriceChart bidPrices={result.bid_prices} />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
