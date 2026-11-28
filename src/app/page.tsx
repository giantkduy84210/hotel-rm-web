"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchDashboard, fetchDayOfWeek, fetchGroupVsTransient, fetchHotels, fetchLeadTimes, fetchOlap, fetchSeasonalSummary, fetchShowupRates } from "@/lib/api";
import type {
  DashboardData,
  Hotel,
  OlapLevel,
  OlapResponse,
} from "@/lib/types";
import {
  formatEuro,
  formatMonth,
  formatNumber,
  formatPercent,
  isoToDate,
} from "@/lib/format";
import { bySeasonOrder } from "@/lib/seasons";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { HotelSelect } from "@/components/hotel-select";
import { LedgerCell, LedgerStrip } from "@/components/ledger";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading, BlockTitle } from "@/components/section-heading";
import { ChartSkeleton, LedgerSkeleton, TableSkeleton } from "@/components/loading";
import { MonthlyRevenueChart } from "@/components/charts/monthly-revenue-chart";
import { SegmentPieChart } from "@/components/charts/segment-pie-chart";
import { OccupancyScatterChart } from "@/components/charts/occupancy-scatter-chart";
import { DayOfWeekChart } from "@/components/charts/day-of-week-chart";
import { GroupTransientChart } from "@/components/charts/group-transient-chart";
import { LeadTimeChart } from "@/components/charts/lead-time-chart";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const OLAP_LEVELS: { value: OlapLevel; label: string }[] = [
  { value: "year", label: "Year" },
  { value: "month", label: "Month" },
  { value: "season", label: "Season" },
];

function periodLabel(period: string): string {
  if (/^\d{4}$/.test(period)) return period;
  if (/^\d{4}-\d{2}$/.test(period)) {
    return new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(
      new Date(`${period}-01T00:00:00`),
    );
  }
  return period;
}

export default function DashboardPage() {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState<string | null>(null);

  const [level, setLevel] = useState<OlapLevel>("month");
  const [segment, setSegment] = useState<string>("all");
  const [olap, setOlap] = useState<OlapResponse | null>(null);
  const [olapLoading, setOlapLoading] = useState(true);
  const [olapError, setOlapError] = useState<string | null>(null);

  const dayOfWeek = useAnalytic(hotel, hydrated, fetchDayOfWeek);
  const seasonal = useAnalytic(hotel, hydrated, fetchSeasonalSummary);
  const groupTransient = useAnalytic(hotel, hydrated, fetchGroupVsTransient);
  const leadTimes = useAnalytic(hotel, hydrated, fetchLeadTimes);
  const showup = useAnalytic(hotel, hydrated, fetchShowupRates);

  useEffect(() => {
    fetchHotels()
      .then(setHotels)
      .catch(() => setHotels([]));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setDashLoading(true);
      setDashError(null);
      try {
        const data = await fetchDashboard(hotel);
        if (cancelled) return;
        setDashboard(data);
        setDashLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setDashError(
          err instanceof Error ? err.message : "Failed to load dashboard.",
        );
        setDashLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setOlapLoading(true);
      setOlapError(null);
      try {
        const data = await fetchOlap(hotel, level, segment === "all" ? null : segment);
        if (cancelled) return;
        setOlap(data);
        setOlapLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setOlapError(
          err instanceof Error ? err.message : "Failed to load OLAP data.",
        );
        setOlapLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, level, segment, hydrated]);

  const activeHotel = hotels.find((h) => h.code === hotel);

  const dataWindow = useMemo(() => {
    const dates = dashboard?.occupancy ?? [];
    if (dates.length === 0) return null;
    const first = dates[0].date;
    const last = dates[dates.length - 1].date;
    const fmt = (iso: string) => {
      const d = isoToDate(iso);
      return d
        ? new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(d)
        : iso;
    };
    return `${fmt(first)} – ${fmt(last)}`;
  }, [dashboard]);

  const kpis = dashboard?.kpis;

  /* Sparkline series for the ledger strip — straight from the loaded data. */
  const sparks = useMemo(() => {
    const revenue = (dashboard?.monthly ?? []).map((m) => m.revenue ?? 0);
    const adr = (dashboard?.monthly ?? []).map((m) => m.adr ?? 0);
    const occupancy = (dashboard?.occupancy ?? [])
      .filter((o) => o.capacity > 0)
      .map((o) => (o.rooms / o.capacity) * 100);
    return { revenue, adr, occupancy };
  }, [dashboard]);

  /* Decision-context facts for the right rail — derived, never invented. */
  const context = useMemo(() => {
    if (!dashboard) return null;
    const total = dashboard.segments.reduce((acc, s) => acc + (s.revenue ?? 0), 0);
    const top = [...dashboard.segments]
      .filter((s) => s.revenue != null)
      .sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0))[0];
    const peak = [...dashboard.monthly]
      .filter((m) => m.revenue != null)
      .sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0))[0];
    const revpar =
      dashboard.kpis.capacity > 0 && dashboard.kpis.nights > 0
        ? dashboard.kpis.revenue / (dashboard.kpis.capacity * dashboard.kpis.nights)
        : null;
    return {
      topSegment: top,
      topShare: top && total > 0 ? (top.revenue ?? 0) / total : null,
      peak,
      revpar,
    };
  }, [dashboard]);

  return (
    <div className="space-y-14">
      {/* ── Document header ─────────────────────────────────────── */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold tracking-tight text-ink">
            The ledger
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-secondary">
            {activeHotel
              ? `${activeHotel.name} · ${activeHotel.city} · capacity ${formatNumber(activeHotel.capacity)} rooms`
              : "Hotel performance across the full analysis window"}
            {dataWindow ? ` · ${dataWindow}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="w-full sm:w-[260px]"
          />
        </div>
      </header>

      {dashError ? <ErrorNote message={dashError} /> : null}

      {/* ── Ledger strip ─────────────────────────────────────────── */}
      {dashLoading ? (
        <LedgerSkeleton cells={4} />
      ) : kpis ? (
        <LedgerStrip>
          <LedgerCell
            label="Revenue"
            value={formatEuro(kpis.revenue)}
            dominant
            sub="Realised revenue, kept bookings"
            hint="Total room revenue from bookings that were not cancelled, across the whole analysis window."
            sparkline={sparks.revenue}
          />
          <LedgerCell
            label="ADR"
            value={formatEuro(kpis.adr, { decimals: 2 })}
            sub="Revenue per kept room-night"
            hint="Average Daily Rate — revenue divided by the number of kept (not cancelled) room-nights."
            sparkline={sparks.adr}
          />
          <LedgerCell
            label="Occupancy"
            value={formatPercent(kpis.occupancy_pct)}
            sub={`Kept nights / ${formatNumber(kpis.capacity)} rooms × ${formatNumber(kpis.nights)} nights`}
            hint="Share of available room-nights that were actually sold. Hover the daily occupancy chart below for night-level detail."
            sparkline={sparks.occupancy.slice(-120)}
          />
          <LedgerCell
            label="Cancellation rate"
            value={formatPercent(kpis.cancellation_pct)}
            sub="Cancelled share of booking-nights"
            hint="Room-nights cancelled as a share of all booked room-nights — the risk that drives the M4 overbooking policy."
          />
        </LedgerStrip>
      ) : null}

      {/* ── Hero: monthly ledger + decision rail ──────────────────── */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="monthly-heading">
          <BlockTitle className="mb-1">Monthly revenue and ADR</BlockTitle>
          <p className="mb-4 text-[13px] text-ink-secondary">
            Realised revenue in bars (left axis), average daily rate traced in
            brass above them (right axis)
          </p>
          {dashLoading ? (
            <ChartSkeleton height={340} />
          ) : dashboard ? (
            <MonthlyRevenueChart data={dashboard.monthly} />
          ) : (
            <p className="py-16 text-center text-[13px] text-ink-secondary">
              No monthly ledger on file for this property.
            </p>
          )}
        </section>

        <aside className="space-y-8">
          <div>
            <p className="micro-label mb-4 border-t border-hairline-strong pt-3">
              Decision context
            </p>
            {dashLoading ? (
              <ChartSkeleton height={240} />
            ) : dashboard && dashboard.segments.length > 0 ? (
              <SegmentPieChart data={dashboard.segments} />
            ) : (
              <p className="text-[13px] text-ink-secondary">
                No segment revenue recorded — nothing to break down.
              </p>
            )}
          </div>

          {context && !dashLoading ? (
            <dl className="space-y-3 border-t border-hairline pt-4">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[12px] text-ink-secondary">RevPAR</dt>
                <dd className="font-mono text-[13px] font-medium text-ink">
                  {context.revpar != null
                    ? formatEuro(context.revpar, { decimals: 2 })
                    : "—"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[12px] text-ink-secondary">
                  Strongest month
                </dt>
                <dd className="font-mono text-[13px] font-medium text-ink">
                  {context.peak
                    ? `${formatMonth(context.peak.month)} · ${formatEuro(context.peak.revenue ?? 0, { compact: true })}`
                    : "—"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[12px] text-ink-secondary">
                  Top segment
                </dt>
                <dd className="font-mono text-[13px] font-medium text-ink">
                  {context.topSegment
                    ? `${context.topSegment.segment}${context.topShare != null ? ` · ${formatPercent(context.topShare * 100, 0)}` : ""}`
                    : "—"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[12px] text-ink-secondary">
                  Room-nights on file
                </dt>
                <dd className="font-mono text-[13px] font-medium text-ink">
                  {formatNumber(kpis?.nights ?? 0)}
                </dd>
              </div>
            </dl>
          ) : null}
        </aside>
      </div>

      {/* ── 01 · Occupancy ───────────────────────────────────────── */}
      <section aria-labelledby="occupancy-heading">
        <SectionHeading
          number="01"
          title="Daily occupancy"
          description="Rooms sold as a share of capacity, inked by season (High = Jun–Aug, Shoulder = Mar–May and Sep–Oct, Low = Nov–Feb)"
        />
        <div className="pt-5">
          {dashLoading ? (
            <ChartSkeleton height={320} />
          ) : dashboard && dashboard.occupancy.length > 0 ? (
            <OccupancyScatterChart data={dashboard.occupancy} />
          ) : (
            <p className="py-16 text-center text-[13px] text-ink-secondary">
              No occupancy history on file.
            </p>
          )}
        </div>
      </section>

      {/* ── 02 · Weekly rhythm ───────────────────────────────────── */}
      <section aria-labelledby="rhythm-heading">
        <SectionHeading
          number="02"
          title="Weekly rhythm"
          description="How the house fills across the week, and how each season reads at its best and worst — Saturdays run the fullest, Sundays are the soft spot"
        />
        <div className="grid grid-cols-1 gap-10 pt-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div>
            <BlockTitle className="mb-3">Average rooms sold by weekday</BlockTitle>
            {dayOfWeek.error ? <ErrorNote message={dayOfWeek.error} /> : null}
            {dayOfWeek.loading ? (
              <ChartSkeleton height={300} />
            ) : dayOfWeek.data && dayOfWeek.data.rows.length > 0 ? (
              <DayOfWeekChart data={dayOfWeek.data.rows} />
            ) : (
              <p className="py-16 text-center text-[13px] text-ink-secondary">
                No day-of-week pattern available.
              </p>
            )}
          </div>
          <div>
            <BlockTitle className="mb-3">Seasonal summary</BlockTitle>
            {seasonal.error ? <ErrorNote message={seasonal.error} /> : null}
            {seasonal.loading ? (
              <TableSkeleton rows={4} />
            ) : seasonal.data && seasonal.data.rows.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Season</TableHead>
                    <TableHead className="text-right">Avg occupancy</TableHead>
                    <TableHead>Peak month</TableHead>
                    <TableHead>Trough month</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bySeasonOrder(seasonal.data.rows).map((row) => (
                    <TableRow key={row.season}>
                      <TableCell className="font-medium">{row.season}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatPercent(row.avg_occ_pct)}
                      </TableCell>
                      <TableCell className="font-mono tabular-nums">
                        {formatMonth(row.peak_month)} ·{" "}
                        <span className="font-medium">
                          {formatPercent(row.peak_occ_pct)}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono tabular-nums">
                        {formatMonth(row.trough_month)} ·{" "}
                        <span className="font-medium">
                          {formatPercent(row.trough_occ_pct)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="py-12 text-center text-[13px] text-ink-secondary">
                No seasonal summary available.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ── 03 · Mix & booking window ───────────────────────────── */}
      <section aria-labelledby="mix-heading">
        <SectionHeading
          number="03"
          title="Mix and booking window"
          description="Where the revenue comes from and how early it commits — group business peaks in the shoulder season and blocks rooms months ahead"
        />
        <div className="grid grid-cols-1 gap-10 pt-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div>
            <BlockTitle className="mb-3">
              Group vs transient revenue by season
            </BlockTitle>
            {groupTransient.error ? (
              <ErrorNote message={groupTransient.error} />
            ) : null}
            {groupTransient.loading ? (
              <ChartSkeleton height={300} />
            ) : groupTransient.data &&
              groupTransient.data.rows.length > 0 ? (
              <GroupTransientChart data={groupTransient.data.rows} />
            ) : (
              <p className="py-16 text-center text-[13px] text-ink-secondary">
                No group versus transient split available.
              </p>
            )}
          </div>
          <div>
            <BlockTitle className="mb-3">Booking lead time by segment</BlockTitle>
            {leadTimes.error ? <ErrorNote message={leadTimes.error} /> : null}
            {leadTimes.loading ? (
              <ChartSkeleton height={300} />
            ) : leadTimes.data && leadTimes.data.rows.length > 0 ? (
              <LeadTimeChart data={leadTimes.data.rows} />
            ) : (
              <p className="py-16 text-center text-[13px] text-ink-secondary">
                No lead time data available.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ── 04 · Overbooking inputs ─────────────────────────────── */}
      <section aria-labelledby="showup-heading">
        <SectionHeading
          number="04"
          title="Show-up rate by season"
          description={`Share of ${hotel}&rsquo;s on-the-books bookings at cut-off h = 7 days before arrival that finally showed up — computed by the same estimator the M4 overbooking model uses`}
        />
        <div className="pt-5">
          {showup.error ? <ErrorNote message={showup.error} /> : null}
          {showup.loading ? (
            <TableSkeleton rows={4} />
          ) : showup.data && showup.data.rows.length > 0 ? (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Season</TableHead>
                    <TableHead className="text-right">
                      On the books (h = {showup.data.cutoff_days}d)
                    </TableHead>
                    <TableHead className="text-right">Showed up</TableHead>
                    <TableHead className="text-right">Show-up rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bySeasonOrder(showup.data.rows).map((row) => (
                    <TableRow key={row.season}>
                      <TableCell className="font-medium">{row.season}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatNumber(row.n_onbooks)}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatNumber(row.n_showed)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-medium tabular-nums">
                        {formatPercent(row.showup_pct)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="mt-3 text-[12px] text-ink-secondary">
                The M4 overbooking model derives its booking limit from these
                probabilities — a lower show-up rate justifies more overbooking
                headroom. Compare hotels by switching the selector above.
              </p>
            </>
          ) : (
            <p className="py-12 text-center text-[13px] text-ink-secondary">
              No show-up data available for this property.
            </p>
          )}
        </div>
      </section>

      {/* ── 05 · Slice & dice ───────────────────────────────────── */}
      <section aria-labelledby="olap-heading">
        <SectionHeading
          number="05"
          title="Slice and dice"
          description="Revenue, kept room-nights and ADR straight from the room-night fact table — choose how to roll up and which segment to focus on"
          aside={
            <div className="flex items-center gap-3">
              <Label htmlFor="olap-level" className="text-[12px] text-ink-secondary">
                Aggregate by
              </Label>
              <Select value={level} onValueChange={(v) => { if (v) setLevel(v); }}>
                <SelectTrigger
                  id="olap-level"
                  className="h-8 w-[110px] font-medium"
                  aria-label="Aggregation level"
                >
                  <SelectValue placeholder="Level" />
                </SelectTrigger>
                <SelectContent>
                  {OLAP_LEVELS.map((l) => (
                    <SelectItem key={l.value} value={l.value}>
                      {l.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Label htmlFor="olap-segment" className="text-[12px] text-ink-secondary">
                Segment
              </Label>
              <Select
                value={segment}
                onValueChange={(v) => setSegment(v ?? "all")}
              >
                <SelectTrigger
                  id="olap-segment"
                  className="h-8 w-[150px] font-medium"
                  aria-label="Market segment"
                >
                  <SelectValue placeholder="All segments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All segments</SelectItem>
                  {(olap?.available_segments ?? []).map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          }
        />
        <div className="pt-5">
          {olapError ? <ErrorNote message={olapError} /> : null}
          {olapLoading ? (
            <TableSkeleton rows={6} />
          ) : olap && olap.rows.length > 0 ? (
            <>
              <div className="max-h-72 overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-background">
                    <TableRow>
                      <TableHead>
                        {level === "year"
                          ? "Year"
                          : level === "month"
                            ? "Month"
                            : "Season"}
                      </TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                      <TableHead className="text-right">Kept nights</TableHead>
                      <TableHead className="text-right">ADR</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {olap.rows.map((row) => (
                      <TableRow key={row.period}>
                        <TableCell className="font-medium">
                          {periodLabel(row.period)}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatEuro(row.revenue)}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatNumber(row.kept_nights)}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatEuro(row.adr, { decimals: 2 })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <span className="micro-label mr-1">Segments on file</span>
                {olap.available_segments.map((s) => (
                  <Badge
                    key={s}
                    variant={segment === s ? "default" : "outline"}
                    className="cursor-default"
                  >
                    {s}
                  </Badge>
                ))}
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-[13px] text-ink-secondary">
              No rows for this level and segment combination.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
