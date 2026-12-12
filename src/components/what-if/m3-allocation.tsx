"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Scale, Trash2, X } from "lucide-react";
import { NextStep, type Next } from "@/components/next-step";
import { cn } from "cn";
import { FIRST_PLAN_DAY } from "@/lib/today";
import { deleteRequest, fetchM3Context, fetchRequests, runM3 } from "@/lib/api";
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
const MAX_NIGHTS = 14;

/** A row on screen, as typed: numbers stay text until they are complete.
    `name` and `request_id` come from a request kept in Group quote. */
interface Row {
  arrival: string;
  nights: string;
  rooms: string;
  room_type: string;
  rate: string;
  name?: string;
  request_id?: number;
}

const whole = (s: string, max: number) => (/^\d+$/.test(s.trim()) && Number(s) >= 1 && Number(s) <= max ? Number(s) : null);
const money = (s: string) => (s.trim() !== "" && Number(s) >= 1 && Number(s) <= 1000 ? Number(s) : null);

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
  const label = (i: number) => rows[i]?.name || `Group ${i + 1}`;
  const update = (i: number, patch: Partial<Row>) => setRows((prev) => prev.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  /* requests kept from Group quote, for this hotel, still to arrive */
  const [kept, setKept] = useState<GroupRequest[]>([]);
  const [asking, setAsking] = useState<number | null>(null);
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

  async function removeKept(id: number) {
    try {
      await deleteRequest(id);
      setKept((cur) => cur.filter((k) => k.id !== id));
      setRows((cur) => cur.filter((r) => r.request_id !== id));
    } catch {
      // the request stays; try again
    } finally {
      setAsking(null);
    }
  }

  const [result, setResult] = useState<M3Result | null>(null);
  const [answeredKey, setAnsweredKey] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete = rows.length > 0 && rows.every((r) => whole(r.nights, MAX_NIGHTS) != null && whole(r.rooms, 1000) != null && money(r.rate) != null && r.arrival);
  const offers: M3Offer[] = useMemo(
    () => (complete ? rows.map((r) => ({ arrival: r.arrival, nights: Number(r.nights), rooms: Number(r.rooms), room_type: r.room_type, rate: Number(r.rate) })) : []),
    [rows, complete],
  );

  /* The week is set by the groups: first arrival to last night. */
  const windowStart = useMemo(() => (rows.length ? [...rows.map((o) => o.arrival)].sort()[0] : null), [rows]);
  const windowEnd = useMemo(() => {
    const ends = rows.filter((o) => whole(o.nights, MAX_NIGHTS) != null).map((o) => addDays(o.arrival, Number(o.nights) - 1));
    return ends.length ? ends.sort().at(-1) ?? null : null;
  }, [rows]);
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

  const validWeek =
    complete &&
    rows.every((o) => o.arrival >= FIRST_ARRIVAL && o.arrival <= LAST_ARRIVAL) &&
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
  const typeName = (t: string) => (typeCap(t) != null ? `Type ${t} · ${typeCap(t)} rooms` : `Type ${t}`);
  const COLS = "lg:grid-cols-[minmax(150px,1.3fr)_100px_100px_185px_110px_minmax(150px,1.2fr)_32px]";
  const chosen = result?.accepted_ids ?? [];
  const others = result ? result.offers.map((_, i) => i).filter((i) => !chosen.includes(i)) : [];

  /* What the comparison suggests, from the groups and their numbers. */
  const next: Next | null = (() => {
    if (!result || stale) return null;
    const closest = others
      .filter((i) => result.offers[i].min_rate != null)
      .sort((a, b) => result.offers[a].min_rate! / result.offers[a].offer.rate - result.offers[b].min_rate! / result.offers[b].offer.rate)[0];
    const noFit = others.filter((i) => result.offers[i].min_rate == null);
    let counter: Pick<Next, "href" | "cta"> = {};
    let counterText = "";
    if (closest != null) {
      const r = result.offers[closest];
      const rate = Math.ceil(r.min_rate!);
      const more = Math.round((r.min_rate! / r.offer.rate - 1) * 100);
      counterText = `${label(closest)} is the closest to fitting: it would need ${more}% more than it offers.`;
      const q = new URLSearchParams({ arrival: r.offer.arrival, nights: String(r.offer.nights), rooms: String(r.offer.rooms), rate: String(rate) });
      counter = { href: `/group-quote?${q.toString()}`, cta: `Counter ${label(closest)} at ${formatEuro(rate, { decimals: 0 })}` };
    }
    if (chosen.length === 0) {
      return {
        why: "None of these groups pays for the rooms it takes this week.",
        means: "Individual guests are worth more on these nights.",
        text: closest != null ? `${counterText} Ask for the rate it needs, or move its dates.` : "Ask each group for more, or move its dates.",
        ...counter,
      };
    }
    return {
      why: `${listGroups(chosen, label)} bring about ${formatEuro(result.group_revenue, { decimals: 0 })} from the groups this week.`,
      means: others.length ? "The others would have to pay more to fit, as listed above." : "Every group fits and pays for its rooms.",
      text: closest != null ? `Answer the first groups, then counter ${label(closest)}: ${counterText.split(": ")[1]}` : noFit.length ? "Answer the first groups, and offer other dates to the one that does not fit." : "Answer the groups and save the decision.",
      ...counter,
    };
  })();

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>
                Groups asking for the same week
                <span className="ml-1.5 font-normal text-muted-foreground">({rows.length})</span>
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
                onClick={() => setRows((prev) => [...prev, { arrival: windowStart ?? FIRST_ARRIVAL, nights: "", rooms: "", room_type: typeList[0], rate: "" }])}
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
                  <div key={k.id} className="flex items-stretch overflow-hidden rounded-lg border bg-background text-[13px]">
                    {asking === k.id ? (
                      <div className="flex items-center gap-3 px-3 py-2">
                        <span className="text-foreground">Delete {k.name}?</span>
                        <button type="button" onClick={() => removeKept(k.id)} className="font-medium text-down hover:underline">Delete</button>
                        <button type="button" onClick={() => setAsking(null)} className="font-medium text-muted-foreground hover:underline">Keep</button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) => [
                              ...prev,
                              { arrival: k.arrival, nights: String(k.nights), rooms: String(k.rooms), room_type: k.room_type || typeList[0], rate: String(k.rate), name: k.name, request_id: k.id },
                            ])
                          }
                          className="px-3 py-2 text-left transition-colors hover:bg-muted/50"
                        >
                          <span className="block font-medium text-foreground">+ {k.name}</span>
                          <span className="block text-muted-foreground tabular-nums">
                            {formatDateShort(k.arrival)} · {k.rooms} rooms × {k.nights} nights · {formatEuro(k.rate, { decimals: 0 })}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete request ${k.name}`}
                          title="Delete this request"
                          onClick={() => setAsking(k.id)}
                          className="border-l px-2 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-down"
                        >
                          <X className="size-3.5" />
                        </button>
                      </>
                    )}
                  </div>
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
            <span>Rate offered</span>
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
                  <Cell label="Nights"><Input
                    aria-label={`Nights group ${i + 1}`}
                    type="number"
                    min={1}
                    max={MAX_NIGHTS}
                    inputMode="numeric"
                    value={o.nights}
                    onChange={(e) => update(i, { nights: e.target.value })}
                    aria-invalid={o.nights !== "" && whole(o.nights, MAX_NIGHTS) == null}
                    className="h-9 bg-background"
                  /></Cell>
                  <Cell label="Rooms"><Input
                    aria-label={`Rooms group ${i + 1}`}
                    type="number"
                    min={1}
                    max={maxRooms(o.room_type)}
                    inputMode="numeric"
                    value={o.rooms}
                    onChange={(e) => update(i, { rooms: e.target.value })}
                    aria-invalid={o.rooms !== "" && whole(o.rooms, maxRooms(o.room_type)) == null}
                    className="h-9 bg-background"
                  /></Cell>
                  <Cell label="Room type"><Select
                    value={o.room_type ?? typeList[0]}
                    items={Object.fromEntries(typeList.map((t) => [t, typeName(t)]))}
                    onValueChange={(v) => update(i, { room_type: String(v) })}
                  >
                    <SelectTrigger className="w-full bg-background" size="sm" aria-label={`Room type group ${i + 1}`}>
                      <SelectValue placeholder="Type" />
                    </SelectTrigger>
                    <SelectContent>
                      {typeList.map((t) => (
                        <SelectItem key={t} value={t}>
                          {typeName(t)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select></Cell>
                  <Cell label="Rate offered"><AdornedInput
                    aria-label={`Rate group ${i + 1}`}
                    adornment="€"
                    type="number"
                    min={1}
                    max={1000}
                    inputMode="decimal"
                    value={o.rate}
                    onChange={(e) => update(i, { rate: e.target.value })}
                    aria-invalid={o.rate !== "" && money(o.rate) == null}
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
                    aria-label={o.request_id != null ? `Take ${label(i)} out of the comparison` : `Remove group ${i + 1}`}
                    title={o.request_id != null ? "Take out of the comparison (the request stays kept)" : "Remove this group"}
                    className="justify-self-end"
                    onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
                {o.name || row ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {o.name ?? ""}
                    {o.name && row ? " · " : ""}
                    {row ? `expected to use ${formatNumber(row.expected_rooms_used, 0)} of the ${formatNumber(row.offer.rooms)} rooms` : ""}
                  </p>
                ) : null}
              </div>
            );
          })}
          {!validWeek && complete ? (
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
                      ? `${label(i)} does not fit alongside them (not enough rooms of its type or in the property).`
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

          {next ? <NextStep next={next} /> : null}

          <StatGrid cols={3}>
            <StatCard label="Expected revenue for the week" value={formatEuro(result.optimal_revenue)} dominant highlight sub="groups put first and individual guests" />
            <StatCard label="From the groups" value={formatEuro(result.group_revenue)} sub="rooms they are expected to use" />
            <StatCard label="From individual guests" value={formatEuro(result.individual_revenue)} sub="expected, in the rooms left" />
          </StatGrid>

          <Card>
            <CardHeader>
              <CardTitle>Do not quote a night below</CardTitle>
              <CardDescription>With the groups above in the property, a room on this night earns at least this much from other guests. Quote nothing lower.</CardDescription>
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
        </div>
      ) : !running && !error ? (
        <div className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
          Add the groups that want the same week and press <b className="text-foreground">Compare the groups</b>.
        </div>
      ) : null}
    </div>
  );
}
