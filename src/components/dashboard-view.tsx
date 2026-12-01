"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarRange, Database, LineChart, RefreshCw, SlidersHorizontal, WifiOff } from "lucide-react";
import {
  API_BASE,
  fetchDashboard,
  fetchDayOfWeek,
  fetchGroupVsTransient,
  fetchHotels,
  fetchLeadTimes,
  fetchSeasonalSummary,
  fetchShowupRates,
} from "@/lib/api";
import type { DashboardData, Hotel, SegmentRow } from "@/lib/types";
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
import { ToggleGroup } from "@/components/olap/toggle-group";
import { StatCard, StatGrid, type StatDelta } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ChartSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/loading";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MonthlyRevenueChart } from "@/components/charts/monthly-revenue-chart";
import { SegmentPieChart } from "@/components/charts/segment-pie-chart";
import { OccupancyScatterChart } from "@/components/charts/occupancy-scatter-chart";
import { DayOfWeekChart } from "@/components/charts/day-of-week-chart";
import { GroupTransientChart } from "@/components/charts/group-transient-chart";
import { LeadTimeChart } from "@/components/charts/lead-time-chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

/** Percent change vs a comparison period — shown on the KPI cards. */
function pctDelta(current: number | null, previous: number | null): StatDelta | undefined {
  if (current == null || previous == null || previous === 0) return undefined;
  const change = (current - previous) / previous;
  if (Math.abs(change) < 0.001)
    return { direction: "flat", label: "flat — last 12m vs prior 12m" };
  const pct = `${Math.abs(change * 100).toFixed(1)}% last 12m vs prior 12m`;
  return { direction: change > 0 ? "up" : "down", label: pct };
}

const DECIDE_NEXT = [
  {
    href: "/forecast",
    icon: LineChart,
    title: "Check demand ahead",
    desc: "Forecast the coming weeks",
  },
  {
    href: "/what-if",
    icon: SlidersHorizontal,
    title: "Test a decision",
    desc: "Rates, overbooking, group offers",
  },
  {
    href: "/olap",
    icon: Database,
    title: "Explore the data",
    desc: "Slice and dice the warehouse",
  },
] as const;

export function DashboardView() {
  const { hotel, setHotel, hydrated } = useSelectedHotel();

  const [hotels, setHotels] = useState<Hotel[]>([]);

  /* KPI period cut: the data's 'present' is Aug 2017 — 26 months (all,
     the canonical window the report uses), 2017 year-to-date, or the
     last complete month alone. */
  const [kpiWindow, setKpiWindow] = useState<"all" | "ytd" | "month">("all");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState<string | null>(null);

  /* Bumped by the Refresh button — re-queries the warehouse in place. */
  const [refreshKey, setRefreshKey] = useState(0);

  const dayOfWeek = useAnalytic(hotel, hydrated, fetchDayOfWeek, refreshKey);
  const seasonal = useAnalytic(hotel, hydrated, fetchSeasonalSummary, refreshKey);
  const groupTransient = useAnalytic(hotel, hydrated, fetchGroupVsTransient, refreshKey);
  const leadTimes = useAnalytic(hotel, hydrated, fetchLeadTimes, refreshKey);
  const showup = useAnalytic(hotel, hydrated, fetchShowupRates, refreshKey);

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
        const data = await fetchDashboard(
          hotel,
          kpiWindow === "all" ? undefined : kpiWindow,
        );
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
  }, [hotel, hydrated, refreshKey, kpiWindow]);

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
    const f = fmt(first);
    const l = fmt(last);
    return f === l ? f : `${f} – ${l}`;
  }, [dashboard]);

  /* Months in the analysis window (Jul 2015 – Aug 2017 = 26), not the
     monthly row count — fact_room_night spills a sliver past the window. */
  /* True while any dataset on the page is loading — drives the Refresh spin. */
  const refreshing =
    dashLoading ||
    dayOfWeek.loading ||
    seasonal.loading ||
    groupTransient.loading ||
    leadTimes.loading ||
    showup.loading;

  const monthsCount = useMemo(() => {
    const dates = dashboard?.occupancy ?? [];
    if (dates.length < 2) return dashboard?.monthly.length ?? 0;
    const a = new Date(dates[0].date);
    const b = new Date(dates[dates.length - 1].date);
    return (
      (b.getFullYear() - a.getFullYear()) * 12 +
      (b.getMonth() - a.getMonth()) +
      1
    );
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

  /* Deltas: last 12 months vs the 12 before (ADR), last 365 nights vs the
     365 before (occupancy). Both computed from data already on the page. */
  const deltas = useMemo(() => {
    if (!dashboard) return { adr: undefined, occupancy: undefined } as {
      adr?: StatDelta;
      occupancy?: StatDelta;
    };
    // Anchor to the analysis window: monthly spills a sliver month past it.
    const lastOcc = dashboard.occupancy[dashboard.occupancy.length - 1];
    const windowEnd = lastOcc ? lastOcc.date.slice(0, 7) : "9999-12";
    const monthly = dashboard.monthly.filter((m) => m.month <= windowEnd);
    const meanAdr = (rows: typeof monthly) => {
      const vals = rows.map((m) => m.adr).filter((v): v is number => v != null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    const occRates = dashboard.occupancy
      .filter((o) => o.capacity > 0)
      .map((o) => (o.rooms / o.capacity) * 100);
    const meanOcc = (rows: number[]) =>
      rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : null;
    return {
      adr: pctDelta(meanAdr(monthly.slice(-12)), meanAdr(monthly.slice(-24, -12))),
      occupancy: pctDelta(meanOcc(occRates.slice(-365)), meanOcc(occRates.slice(-730, -365))),
    };
  }, [dashboard]);

  /* Donut: keep named segments ≥1% of revenue, fold the rest into "Other". */
  const segments = useMemo<SegmentRow[]>(() => {
    if (!dashboard) return [];
    const total = dashboard.segments.reduce((acc, s) => acc + (s.revenue ?? 0), 0);
    if (total <= 0) return dashboard.segments;
    const major = dashboard.segments.filter((s) => (s.revenue ?? 0) / total >= 0.01);
    const rest = dashboard.segments
      .filter((s) => (s.revenue ?? 0) / total < 0.01)
      .reduce((acc, s) => acc + (s.revenue ?? 0), 0);
    return rest > 0 ? [...major, { segment: "Other", revenue: rest }] : major;
  }, [dashboard]);

  /* Weekend vs midweek gap in rooms sold — plain-words caption. */
  const weekendGap = useMemo(() => {
    const rows = dayOfWeek.data?.rows ?? [];
    if (rows.length < 7) return null;
    const mean = (xs: typeof rows) =>
      xs.length ? xs.reduce((a, r) => a + r.avg_rooms, 0) / xs.length : null;
    const weekend = mean(rows.filter((r) => r.day === "Friday" || r.day === "Saturday"));
    const midweek = mean(rows.filter((r) => r.day !== "Friday" && r.day !== "Saturday"));
    if (weekend == null || midweek == null) return null;
    return weekend - midweek;
  }, [dayOfWeek.data]);

  /* Season scorecard: seasonal summary + show-up rate joined by season. */
  const scorecard = useMemo(() => {
    const seasonalRows = seasonal.data?.rows ?? [];
    const showupRows = showup.data?.rows ?? [];
    return bySeasonOrder(seasonalRows).map((row) => ({
      ...row,
      showup: showupRows.find((u) => u.season === row.season) ?? null,
    }));
  }, [seasonal.data, showup.data]);

  const scorecardLoading = seasonal.loading || showup.loading;

  /* When the backend is down, all six datasets fail with the same
     "cannot reach the API" error — one page-level banner instead of six
     stacked alerts. Individual inline notes stay for run-time failures
     of a single dataset. */
  const allOffline = Boolean(
    dashError &&
      dayOfWeek.error &&
      seasonal.error &&
      groupTransient.error &&
      leadTimes.error &&
      showup.error,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        actions={
          <>
            <HotelSelect
              hotels={hotels}
              value={hotel}
              onChange={setHotel}
              className="w-full sm:w-[260px]"
            />
            <ToggleGroup
              ariaLabel="KPI period"
              options={[
                { value: "all", label: "26 months" },
                { value: "ytd", label: "2017 YTD" },
                { value: "month", label: "Aug 2017" },
              ]}
              value={kpiWindow}
              onChange={(v) => setKpiWindow(v as "all" | "ytd" | "month")}
              className="w-fit"
            />
            {dataWindow ? (
              <div
                className="flex h-9 shrink-0 items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] text-muted-foreground"
                title={`Analysis window — every figure on this page is computed over these ${monthsCount} months.`}
              >
                <CalendarRange className="size-3.5 shrink-0 text-primary" />
                <span className="whitespace-nowrap tabular-nums">{dataWindow}</span>
                <span aria-hidden="true" className="text-muted-foreground/50">
                  ·
                </span>
                <span className="whitespace-nowrap">
                  {monthsCount} {monthsCount === 1 ? "month" : "months"}
                </span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              disabled={refreshing}
              aria-label="Refresh data"
              title="Refresh — re-query the warehouse now"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-colors hover:bg-muted/60 disabled:opacity-50"
            >
              <RefreshCw
                className={cn("size-4", refreshing && "animate-spin")}
              />
            </button>
          </>
        }
      />

      {allOffline ? (
        <Alert className="border-warn/40 bg-warn/[0.04]">
          <WifiOff className="text-warn" />
          <AlertTitle className="text-foreground">
            The backend is offline
          </AlertTitle>
          <AlertDescription className="text-muted-foreground">
            Cannot reach the API at {API_BASE} — every figure on this page
            comes from it. Start the FastAPI backend, then press Refresh.
          </AlertDescription>
        </Alert>
      ) : dashError ? (
        <ErrorNote message={dashError} />
      ) : null}

      {/* ── How are we doing? — KPI strip ───────────────────────── */}
      {dashLoading ? (
        <StatGridSkeleton cells={4} />
      ) : kpis ? (
        <StatGrid>
          <StatCard
            label="RevPAR"
            value={
              context?.revpar != null
                ? formatEuro(context.revpar, { decimals: 2 })
                : "—"
            }
            dominant
            sub={`${formatEuro(kpis.revenue, { compact: true })} over ${monthsCount} ${monthsCount === 1 ? "month" : "months"}`}
            sparkline={sparks.revenue}
          />
          <StatCard
            label="ADR"
            value={formatEuro(kpis.adr, { decimals: 2 })}
            sub="Average rate per night sold"
            delta={deltas.adr}
            sparkline={sparks.adr}
          />
          <StatCard
            label="Occupancy"
            value={formatPercent(kpis.occupancy_pct)}
            sub={`Of ${formatNumber(kpis.capacity)} rooms`}
            delta={deltas.occupancy}
            sparkline={sparks.occupancy.slice(-120)}
          />
          <StatCard
            label="Cancellation rate"
            value={formatPercent(kpis.cancellation_pct)}
            sub="Of booked room-nights cancelled"
            tone="negative"
          />
        </StatGrid>
      ) : null}

      {/* ── Revenue, rate and mix ────────────────────────────────── */}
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
            ) : segments.length > 0 ? (
              <SegmentPieChart data={segments} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No segment data yet.
              </p>
            )}
            {context && !dashLoading ? (
              <dl className="mt-4 space-y-2.5 border-t pt-4">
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
              </dl>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* ── When are we full? ────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>When are we full?</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div>
              {dashLoading ? (
                <ChartSkeleton height={320} />
              ) : dashboard && dashboard.occupancy.length > 0 ? (
                <OccupancyScatterChart data={dashboard.occupancy} />
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  No occupancy data yet.
                </p>
              )}
            </div>
            <div>
              {!allOffline && dayOfWeek.error ? <ErrorNote message={dayOfWeek.error} /> : null}
              {dayOfWeek.loading ? (
                <ChartSkeleton height={300} />
              ) : dayOfWeek.data && dayOfWeek.data.rows.length > 0 ? (
                <>
                  <DayOfWeekChart data={dayOfWeek.data.rows} />
                  {weekendGap != null ? (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Weekends run ~{Math.round(weekendGap)} more rooms than
                      midweek.
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  No day-of-week data yet.
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Who books, and do they show up? ─────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Who books, and do they show up?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div>
              {!allOffline && seasonal.error ? <ErrorNote message={seasonal.error} /> : null}
              {!allOffline && showup.error ? <ErrorNote message={showup.error} /> : null}
              {scorecardLoading ? (
                <TableSkeleton rows={4} />
              ) : scorecard.length > 0 ? (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Season</TableHead>
                        <TableHead className="text-right">Avg occupancy</TableHead>
                        <TableHead>Peak month</TableHead>
                        <TableHead className="text-right">Show-up rate</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scorecard.map((row) => (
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
                          <TableCell className="text-right font-medium tabular-nums">
                            {row.showup
                              ? formatPercent(row.showup.showup_pct)
                              : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Show-up: share of on-the-books bookings 7+ days out that
                    finally arrived — the input Overbooking works from.
                  </p>
                </>
              ) : (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No seasonal data yet.
                </p>
              )}
            </div>

            <div>
              {!allOffline && groupTransient.error ? (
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
            </div>
          </div>

          <div>
            {!allOffline && leadTimes.error ? <ErrorNote message={leadTimes.error} /> : null}
            {leadTimes.loading ? (
              <ChartSkeleton height={260} />
            ) : leadTimes.data && leadTimes.data.rows.length > 0 ? (
              <LeadTimeChart data={leadTimes.data.rows} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No data yet.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── Decide next ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {DECIDE_NEXT.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group rounded-xl border bg-card p-5 shadow-card transition-colors hover:bg-muted/50"
          >
            <div className="flex items-start justify-between gap-3">
              <item.icon className="mt-0.5 size-5 text-primary" />
              <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </div>
            <p className="mt-3 text-[15px] font-semibold text-foreground">
              {item.title}
            </p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">{item.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
