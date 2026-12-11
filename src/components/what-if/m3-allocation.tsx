"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Scale, Trash2 } from "lucide-react";
import { MiniStepper } from "@/components/what-if/fields";
import { cn } from "cn";
import { FIRST_PLAN_DAY } from "@/lib/today";
import { fetchM3Context, fetchRequests, runM3 } from "@/lib/api";
import { SaveDecision } from "@/components/decision/save-decision";
import type { GroupRequest, M3Context, M3Offer, M3Params, M3Result } from "@/lib/types";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const FIRST_ARRIVAL = FIRST_PLAN_DAY;
const LAST_ARRIVAL = "2017-12-29";

/** A row on screen: the offer sent to the comparison, plus the name and the
    kept request it came from (both stay on this screen). */
type Row = M3Offer & { name?: string; request_id?: number };

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function nightsBetween(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  return Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
}

function windowLabel(start: string, end: string): string | null {
  const s = isoToDate(start);
  const e = isoToDate(end);
  if (!s || !e) return null;
  const month = new Intl.DateTimeFormat("en", { month: "short" });
  const day = new Intl.DateTimeFormat("en", { day: "numeric" });
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${day.format(s)}–${day.format(e)} ${month.format(e)} ${e.getFullYear()}`;
  }
  return `${formatDateShort(start)} – ${formatDateShort(end)}`;
}

function weekdayShort(iso: string): { wd: string; day: string } {
  const d = new Date(`${iso}T00:00:00`);
  return {
    wd: d.toLocaleDateString("en-GB", { weekday: "short" }),
    day: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
  };
}

/** On a phone the column headings are hidden, so each control carries its own label. */
function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground lg:hidden">{label}</span>
      {children}
    </div>
  );
}

function listGroups(ids: number[], label: (i: number) => string): string {
  const names = ids.map(label);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function M3Allocation() {
  const { hotel, hydrated } = useSelectedHotel();
  const [rows, setRows] = useState<Row[]>([]);
  const offers: M3Offer[] = useMemo(
    () => rows.map(({ arrival, nights, rooms, room_type, rate }) => ({ arrival, nights, rooms, room_type, rate })),
    [rows],
  );
  const setOffers = (update: (prev: Row[]) => Row[]) => setRows(update(rows));
  const label = (i: number) => rows[i]?.name || `Group ${i + 1}`;

  /* requests kept from Group quote, for this hotel, still to arrive */
  const [kept, setKept] = useState<GroupRequest[]>([]);
  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new hotel starts an empty comparison
    setRows([]);
    fetchRequests(hotel)
      .then((d) => live && setKept(d.requests))
      .catch(() => live && setKept([]));
    return () => {
      live = false;
    };
  }, [hotel, hydrated]);
  const notAdded = kept.filter((k) => !rows.some((r) => r.request_id === k.id));

  const [result, setResult] = useState<M3Result | null>(null);
  const [answeredKey, setAnsweredKey] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* The week is set by the groups: first arrival to last night. */
  const windowStart = useMemo(() => (offers.length ? [...offers.map((o) => o.arrival)].sort()[0] : null), [offers]);
  const windowEnd = useMemo(
    () => (offers.length ? offers.map((o) => addDays(o.arrival, o.nights - 1)).sort().at(-1) ?? null : null),
    [offers],
  );
  const params: M3Params = { hotel, start_date: windowStart ?? "", end_date: windowEnd ?? "", offers };
  const key = JSON.stringify(params);
  const stale = result != null && answeredKey !== key;

  const contextFetcher = useCallback(
    (h: string) => (windowStart && windowEnd ? fetchM3Context(h, windowStart, windowEnd) : Promise.resolve(null)),
    [windowStart, windowEnd],
  );
  const context = useAnalytic<M3Context | null>(hotel, hydrated, contextFetcher).data;
  const types = context?.room_types ?? [];
  const typeCap = (t?: string) => types.find((x) => x.type === t)?.capacity ?? null;
  const maxRooms = (t?: string) => Math.max(1, Math.min((context?.capacity ?? 187) - 1, typeCap(t) ?? 226));

  const update = (i: number, patch: Partial<Row>) =>
    setOffers((prev) => prev.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  const validWeek =
    offers.length > 0 &&
    offers.every((o) => o.arrival >= FIRST_ARRIVAL && o.arrival <= LAST_ARRIVAL && o.nights >= 1) &&
    windowStart != null &&
    windowEnd != null &&
    nightsBetween(windowStart, windowEnd) <= 14;

  async function compare() {
    if (!validWeek) return;
    setRunning(true);
    setError(null);
    try {
      const res = await runM3(params);
      setResult(res);
      setAnsweredKey(key);
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : "The groups could not be compared.");
    } finally {
      setRunning(false);
    }
  }

  const typeList = types.length ? types.map((t) => t.type) : ["A", "D", "E"];
  const COLS = "lg:grid-cols-[minmax(150px,1.3fr)_120px_120px_96px_120px_minmax(150px,1.2fr)_32px]";
  const chosen = result?.accepted_ids ?? [];
  const others = result ? result.offers.map((_, i) => i).filter((i) => !chosen.includes(i)) : [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>
                Groups asking for the same week
                <span className="ml-1.5 font-normal text-muted-foreground">({offers.length})</span>
              </CardTitle>
              <CardDescription className="max-w-xl">
                Not all of them may fit. Enter each group, then compare: the screen says which groups to put
                first and what the others would need to pay.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              {windowStart && windowEnd ? (
                <p className="rounded-md border bg-muted/40 px-3 py-1.5 text-[13px] tabular-nums">
                  <span className="text-muted-foreground">Week </span>
                  <b className="font-semibold">{windowLabel(windowStart, windowEnd)}</b>
                  <span className="text-muted-foreground"> · {nightsBetween(windowStart, windowEnd)} nights</span>
                </p>
              ) : null}
              <Button
                variant="outline"
                onClick={() =>
                  setOffers((prev) => [
                    ...prev,
                    { arrival: windowStart ?? FIRST_ARRIVAL, nights: 2, rooms: 10, room_type: typeList[0], rate: 60 },
                  ])
                }
              >
                + Add group
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-1">
          {notAdded.length ? (
            <div className="mb-3 rounded-xl border bg-muted/30 p-3">
              <p className="px-1 pb-2 text-[13px] font-medium text-foreground">Requests kept from Group quote</p>
              <div className="flex flex-wrap gap-2">
                {notAdded.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() =>
                      setOffers((prev) => [
                        ...prev,
                        { arrival: k.arrival, nights: k.nights, rooms: k.rooms, room_type: k.room_type || typeList[0], rate: k.rate, name: k.name, request_id: k.id },
                      ])
                    }
                    className="rounded-lg border bg-background px-3 py-2 text-left text-[13px] transition-colors hover:border-primary"
                  >
                    <span className="block font-medium text-foreground">+ {k.name}</span>
                    <span className="block text-muted-foreground tabular-nums">
                      {formatDateShort(k.arrival)} · {k.rooms} rooms × {k.nights} nights · {formatEuro(k.rate, { decimals: 0 })}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : rows.length === 0 ? (
            <p className="mb-3 rounded-xl border border-dashed px-4 py-3 text-[13px] text-muted-foreground">
              No requests kept yet. Keep them from <b className="text-foreground">Group quote</b>, or press <b className="text-foreground">+ Add group</b> to enter one here.
            </p>
          ) : null}
          <div className={cn("hidden gap-x-3 px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground lg:grid", COLS)}>
            <span>Arrival</span>
            <span>Nights</span>
            <span>Rooms</span>
            <span>Room type</span>
            <span>Rate asked</span>
            <span className="text-right">Answer</span>
            <span />
          </div>
          {rows.map((o, i) => {
            const row = !stale ? result?.offers[i] : undefined;
            return (
              <div
                key={i}
                data-testid={`offer-${i}`}
                className={cn(
                  "rounded-xl border p-3 transition-colors",
                  row ? (row.accepted ? "border-up/30 bg-up/[0.04]" : "border-amber-300/60 bg-amber-500/[0.04]") : "bg-muted/20",
                )}
              >
                <div className={cn("grid grid-cols-2 items-center gap-x-3 gap-y-2", COLS)}>
                  <Cell label="Arrival"><Input
                    aria-label={`Arrival group ${i + 1}`}
                    type="date"
                    value={o.arrival}
                    min={FIRST_ARRIVAL}
                    max={LAST_ARRIVAL}
                    onChange={(e) => update(i, { arrival: e.target.value || FIRST_ARRIVAL })}
                    className="h-9 bg-background"
                  /></Cell>
                  <Cell label="Nights"><MiniStepper label={`Nights group ${i + 1}`} value={o.nights} min={1} max={7} onChange={(n) => update(i, { nights: n })} /></Cell>
                  <Cell label="Rooms"><MiniStepper label={`Rooms group ${i + 1}`} value={o.rooms} min={1} max={maxRooms(o.room_type)} onChange={(n) => update(i, { rooms: n })} /></Cell>
                  <Cell label="Room type"><Select
                    value={o.room_type ?? typeList[0]}
                    items={Object.fromEntries(typeList.map((t) => [t, `Type ${t}`]))}
                    onValueChange={(v) => update(i, { room_type: String(v), rooms: Math.min(o.rooms, maxRooms(String(v))) })}
                  >
                    <SelectTrigger className="w-full bg-background" size="sm" aria-label={`Room type group ${i + 1}`}>
                      <SelectValue placeholder="Type" />
                    </SelectTrigger>
                    <SelectContent>
                      {typeList.map((t) => (
                        <SelectItem key={t} value={t}>
                          Type {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select></Cell>
                  <Cell label="Rate asked"><AdornedInput
                    aria-label={`Rate group ${i + 1}`}
                    adornment="€"
                    type="number"
                    min={1}
                    max={1000}
                    value={o.rate}
                    onChange={(e) => update(i, { rate: Math.min(1000, Math.max(1, Number(e.target.value) || 1)) })}
                    className="[&_input]:h-9 [&_input]:bg-background [&_input]:font-semibold"
                  /></Cell>
                  <div className="text-right">
                    {row ? (
                      row.accepted ? (
                        <Badge variant="success" className="px-3">Put first</Badge>
                      ) : row.min_rate == null ? (
                        <Badge variant="outline" className="px-3">Does not fit</Badge>
                      ) : (
                        <span className="text-[13px] font-semibold tabular-nums text-warn-ink">
                          Needs at least {formatEuro(row.min_rate, { decimals: 2 })}
                        </span>
                      )
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove group ${i + 1}`}
                    className="justify-self-end"
                    onClick={() => setOffers((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {label(i)}: {formatNumber(o.rooms)} rooms × {formatNumber(o.nights)} nights at{" "}
                  {formatEuro(o.rate, { decimals: 0 })}
                  {row ? ` · expected to use ${formatNumber(row.expected_rooms_used, 0)} rooms` : ""}
                </p>
              </div>
            );
          })}
          {!validWeek && offers.length ? (
            <p className="px-1 pt-1 text-xs font-medium text-warn-ink">
              Arrivals must be between {formatDateShort(FIRST_ARRIVAL)} and {formatDateShort(LAST_ARRIVAL)}, all within two weeks.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3 pt-3">
            <Button onClick={compare} disabled={running || !hydrated || !validWeek} className="gap-2">
              <Scale className="size-4" aria-hidden="true" />
              {running ? "Comparing…" : "Compare the groups"}
            </Button>
            {stale ? (
              <span className="text-[13px] text-muted-foreground">The groups changed. Press the button to update the answer.</span>
            ) : null}
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </CardContent>
      </Card>

      {running && !result ? <StatGridSkeleton cells={3} /> : null}
      {result ? (
        <div className={cn("space-y-4 transition-opacity duration-300", (stale || running) && "opacity-60")}>
          <ResultWarnings warnings={result.warnings} />
          <Card>
            <CardContent className="space-y-2">
              <p className="text-[17px] font-semibold leading-snug text-foreground">
                {chosen.length === 0
                  ? "None of these groups pays for the rooms it takes this week."
                  : `Put ${listGroups(chosen, label)} first: together they bring the most money for the week.`}
              </p>
              {others.map((i) => {
                const r = result.offers[i];
                return (
                  <p key={i} className="text-[14px] text-foreground/85">
                    {r.min_rate == null
                      ? `${label(i)} does not fit alongside them (not enough rooms of its type or in the hotel).`
                      : `${label(i)}: to take it as well, it needs to pay at least ${formatEuro(r.min_rate, { decimals: 2 })} per room per night (it offers ${formatEuro(r.offer.rate, { decimals: 0 })}).`}
                  </p>
                );
              })}
              <SaveDecision
                className="pt-2"
                hotel={hotel}
                screen="Groups this week"
                summary={`Week ${windowStart && windowEnd ? windowLabel(windowStart, windowEnd) : ""}: ${
                  chosen.length ? `put ${listGroups(chosen, label)} first` : "no group pays for its rooms"
                }${others.map((i) => (result.offers[i].min_rate == null ? `; ${label(i)} does not fit` : `; ${label(i)} needs ${formatEuro(result.offers[i].min_rate!, { decimals: 2 })}`)).join("")}`}
                details={{ offers: rows }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>One room this night is worth at least</CardTitle>
              <CardDescription>With the groups above in the hotel. Quote no night below its number.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {result.nights_detail.map((n) => {
                  const { wd, day } = weekdayShort(n.date);
                  return (
                    <div key={n.date} className={cn("rounded-lg border p-3", n.quiet ? "bg-muted/30" : "border-primary/25 bg-primary/[0.05]")}>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        {wd} {day}
                      </p>
                      {n.quiet ? (
                        <p className="mt-1 text-[12px] leading-snug text-muted-foreground">Plenty of rooms: any rate pays</p>
                      ) : (
                        <p className="mt-1 text-[20px] font-semibold tabular-nums text-primary-ink">{formatEuro(n.room_value, { decimals: 0 })}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <StatGrid cols={3}>
            <StatCard label="Expected revenue for the week" value={formatEuro(result.optimal_revenue)} dominant highlight sub="groups put first and individual guests" />
            <StatCard label="From the groups" value={formatEuro(result.group_revenue)} sub="rooms they are expected to use" />
            <StatCard label="From individual guests" value={formatEuro(result.individual_revenue)} sub="expected, in the rooms left" />
          </StatGrid>

        </div>
      ) : !running && !error ? (
        <div className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
          Add the groups that want the same week and press <b className="text-foreground">Compare the groups</b>.
        </div>
      ) : null}
    </div>
  );
}
