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
import { StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/loading";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardAction,
} from "@/components/ui/card";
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

  /* Sparkline series for the KPI cards — straight from the loaded data. */
  const sparks = useMemo(() => {
    const revenue = (dashboard?.monthly ?? []).map((m) => m.revenue ?? 0);
    const adr = (dashboard?.monthly ?? []).map((m) => m.adr ?? 0);
    const occupancy = (dashboard?.occupancy ?? [])
      .filter((o) => o.capacity > 0)
      .map((o) => (o.rooms / o.capacity) * 100);
    return { revenue, adr, occupancy };
  }, [dashboard]);

  /* Context facts — derived, never invented. */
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
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={
          activeHotel
            ? `${activeHotel.name} · ${activeHotel.city}${dataWindow ? ` · ${dataWindow}` : ""}`
            : (dataWindow ?? undefined)
        }
        actions={
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="w-full sm:w-[260px]"
          />
        }
      />

      {dashError ? <ErrorNote message={dashError} /> : null}

      {/* ── KPI cards ───────────────────────────────────────────── */}
      {dashLoading ? (
        <StatGridSkeleton cells={4} />
      ) : kpis ? (
        <StatGrid>
          <StatCard
            label="Revenue"
            value={formatEuro(kpis.revenue)}
            dominant
            sub="Realised revenue"
            sparkline={sparks.revenue}
          />
          <StatCard
            label="ADR"
            value={formatEuro(kpis.adr, { decimals: 2 })}
            sub="Per kept room-night"
            sparkline={sparks.adr}
          />
          <StatCard
            label="Occupancy"
            value={formatPercent(kpis.occupancy_pct)}
            sub={`Of ${formatNumber(kpis.capacity)} rooms`}
            sparkline={sparks.occupancy.slice(-120)}
          />
          <StatCard
            label="Cancellation rate"
            value={formatPercent(kpis.cancellation_pct)}
            sub="Of booking-nights"
          />
        </StatGrid>
      ) : null}

      {/* ── Monthly revenue + segment mix ───────────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Monthly revenue and ADR</CardTitle>
          </CardHeader>
          <CardContent>
            {dashLoading ? (
              <ChartSkeleton height={320} />
            ) : dashboard ? (
              <MonthlyRevenueChart data={dashboard.monthly} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No monthly data yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Revenue by segment</CardTitle>
          </CardHeader>
          <CardContent>
            {dashLoading ? (
              <ChartSkeleton height={240} />
            ) : dashboard && dashboard.segments.length > 0 ? (
              <SegmentPieChart data={dashboard.segments} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No segment data yet.
              </p>
            )}
            {context && !dashLoading ? (
              <dl className="mt-4 space-y-2.5 border-t pt-4">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[13px] text-muted-foreground">RevPAR</dt>
                  <dd className="text-[13px] font-medium tabular-nums text-foreground">
                    {context.revpar != null
                      ? formatEuro(context.revpar, { decimals: 2 })
                      : "—"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[13px] text-muted-foreground">
                    Strongest month
                  </dt>
                  <dd className="text-[13px] font-medium tabular-nums text-foreground">
                    {context.peak
                      ? `${formatMonth(context.peak.month)} · ${formatEuro(context.peak.revenue ?? 0, { compact: true })}`
                      : "—"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[13px] text-muted-foreground">
                    Top segment
                  </dt>
                  <dd className="text-[13px] font-medium tabular-nums text-foreground">
                    {context.topSegment
                      ? `${context.topSegment.segment}${context.topShare != null ? ` · ${formatPercent(context.topShare * 100, 0)}` : ""}`
                      : "—"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-[13px] text-muted-foreground">
                    Room-nights
                  </dt>
                  <dd className="text-[13px] font-medium tabular-nums text-foreground">
                    {formatNumber(kpis?.nights ?? 0)}
                  </dd>
                </div>
              </dl>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* ── Daily occupancy ─────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Daily occupancy</CardTitle>
        </CardHeader>
        <CardContent>
          {dashLoading ? (
            <ChartSkeleton height={320} />
          ) : dashboard && dashboard.occupancy.length > 0 ? (
            <OccupancyScatterChart data={dashboard.occupancy} />
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              No occupancy data yet.
            </p>
          )}
        </CardContent>
      </Card>

      {/* ── Weekly rhythm ───────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Average rooms sold by weekday</CardTitle>
          </CardHeader>
          <CardContent>
            {dayOfWeek.error ? <ErrorNote message={dayOfWeek.error} /> : null}
            {dayOfWeek.loading ? (
              <ChartSkeleton height={300} />
            ) : dayOfWeek.data && dayOfWeek.data.rows.length > 0 ? (
              <DayOfWeekChart data={dayOfWeek.data.rows} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No day-of-week data yet.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Seasonal summary</CardTitle>
          </CardHeader>
          <CardContent>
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
                      <TableCell className="text-right tabular-nums">
                        {formatPercent(row.avg_occ_pct)}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatMonth(row.peak_month)} ·{" "}
                        <span className="font-medium">
                          {formatPercent(row.peak_occ_pct)}
                        </span>
                      </TableCell>
                      <TableCell className="tabular-nums">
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
              <p className="py-12 text-center text-sm text-muted-foreground">
                No seasonal data yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Mix & booking window ───────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Group vs transient revenue by season</CardTitle>
          </CardHeader>
          <CardContent>
            {groupTransient.error ? (
              <ErrorNote message={groupTransient.error} />
            ) : null}
            {groupTransient.loading ? (
              <ChartSkeleton height={300} />
            ) : groupTransient.data &&
              groupTransient.data.rows.length > 0 ? (
              <GroupTransientChart data={groupTransient.data.rows} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No data yet.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Booking lead time by segment</CardTitle>
          </CardHeader>
          <CardContent>
            {leadTimes.error ? <ErrorNote message={leadTimes.error} /> : null}
            {leadTimes.loading ? (
              <ChartSkeleton height={300} />
            ) : leadTimes.data && leadTimes.data.rows.length > 0 ? (
              <LeadTimeChart data={leadTimes.data.rows} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No data yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Show-up rate ────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Show-up rate by season</CardTitle>
        </CardHeader>
        <CardContent>
          {showup.error ? <ErrorNote message={showup.error} /> : null}
          {showup.loading ? (
            <TableSkeleton rows={4} />
          ) : showup.data && showup.data.rows.length > 0 ? (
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
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(row.n_onbooks)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(row.n_showed)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatPercent(row.showup_pct)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No show-up data yet.
            </p>
          )}
        </CardContent>
      </Card>

      {/* ── Slice & dice ───────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Slice and dice</CardTitle>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2.5">
              <Label htmlFor="olap-level" className="text-xs text-muted-foreground">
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
              <Label htmlFor="olap-segment" className="text-xs text-muted-foreground">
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
          </CardAction>
        </CardHeader>
        <CardContent>
          {olapError ? <ErrorNote message={olapError} /> : null}
          {olapLoading ? (
            <TableSkeleton rows={6} />
          ) : olap && olap.rows.length > 0 ? (
            <>
              <div className="max-h-72 overflow-y-auto rounded-lg border">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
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
                        <TableCell className="text-right tabular-nums">
                          {formatEuro(row.revenue)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(row.kept_nights)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEuro(row.adr, { decimals: 2 })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-muted-foreground">
                  Segments
                </span>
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
            <p className="py-12 text-center text-sm text-muted-foreground">
              No rows for this level and segment.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
