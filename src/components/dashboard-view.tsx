"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarRange, Database, LineChart, RefreshCw, SlidersHorizontal, WifiOff } from "lucide-react";
import {
  API_BASE,
  fetchDashboard,
  fetchDayOfWeek,
  fetchGroupVsTransient,
  fetchLeadTimes,
  fetchMonthlySummary,
  fetchShowupRates,
} from "@/lib/api";
import type { DashboardData, SegmentRow } from "@/lib/types";
import {
  formatEuro,
  formatNumber,
  formatPercent,
  isoToDate,
} from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useAnalytic } from "@/hooks/use-analytic";
import { ToggleGroup } from "@/components/olap/toggle-group";
import { StatCard, StatGrid } from "@/components/stat-card";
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
    desc: "Revenue by month, segment and room type",
  },
] as const;

export function DashboardView() {
  const { hotel, hydrated } = useSelectedHotel();

  /* KPI period cut: the data's 'present' is Aug 2017 — all data (the
     canonical 26-month window the report uses), 2017 year-to-date, or the
     last complete month alone. This cuts the KPI strip only; the charts
     below always keep the full window so the year switch and the monthly
     series stay meaningful. */
  const [kpiWindow, setKpiWindow] = useState<"all" | "ytd" | "month">("all");
  const [occupancyYear, setOccupancyYear] = useState<number | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState<string | null>(null);

  /* The windowed copy behind the KPI strip (null while 'all', where the full
     dashboard's KPIs are used directly). */
  const [kpiCut, setKpiCut] = useState<DashboardData | null>(null);
  const [kpiCutLoading, setKpiCutLoading] = useState(false);
  const [kpiCutError, setKpiCutError] = useState<string | null>(null);

  /* Bumped by the Refresh button — re-queries the warehouse in place. */
  const [refreshKey, setRefreshKey] = useState(0);

  /* Year switcher for "When are we full?" — one year at a time, Jan–Dec.
     It drives both the daily scatter and the weekday pattern. */
  const occupancyYears = useMemo(() => {
    const years = new Set<number>();
    for (const row of dashboard?.occupancy ?? []) {
      if (row.date) years.add(Number(row.date.slice(0, 4)));
    }
    return [...years].sort((a, b) => a - b);
  }, [dashboard]);

  const occupancyYearDefault = useMemo(() => {
    for (const y of [...occupancyYears].reverse()) {
      const months = new Set(
        (dashboard?.occupancy ?? [])
          .filter((r) => r.date.slice(0, 4) === String(y))
          .map((r) => r.date.slice(5, 7)),
      );
      if (months.size === 12) return y;
    }
    return occupancyYears[occupancyYears.length - 1] ?? null;
  }, [occupancyYears, dashboard]);

  const selectedOccupancyYear = occupancyYear ?? occupancyYearDefault;

  const dayOfWeek = useAnalytic(
    hotel,
    hydrated,
    useCallback(
      (h: string) => fetchDayOfWeek(h, selectedOccupancyYear ?? undefined),
      [selectedOccupancyYear],
    ),
    refreshKey,
  );
  const monthly = useAnalytic(hotel, hydrated, fetchMonthlySummary, refreshKey);
  const groupTransient = useAnalytic(hotel, hydrated, fetchGroupVsTransient, refreshKey);
  const leadTimes = useAnalytic(hotel, hydrated, fetchLeadTimes, refreshKey);
  const showup = useAnalytic(hotel, hydrated, fetchShowupRates, refreshKey);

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
  }, [hotel, hydrated, refreshKey]);

  /* The KPI cut is a second, small request so the charts never follow it. */
  useEffect(() => {
    if (!hydrated || kpiWindow === "all") return;
    let cancelled = false;
    void (async () => {
      setKpiCutLoading(true);
      setKpiCutError(null);
      setKpiCut(null);
      try {
        const data = await fetchDashboard(hotel, kpiWindow);
        if (cancelled) return;
        setKpiCut(data);
        setKpiCutLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setKpiCutError(
          err instanceof Error ? err.message : "Failed to load the KPI period.",
        );
        setKpiCutLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, hydrated, kpiWindow, refreshKey]);

  /* The period label beside the KPI switch: the exact span the strip covers,
     counted in months for a multi-month window and in days for one month.
     The charts below keep the full window, so this never doubles as a
     page-wide date filter. */
  const kpiPeriod = useMemo(() => {
    const dates = dashboard?.occupancy ?? [];
    if (dates.length === 0) return null;
    const first = dates[0].date;
    const last = dates[dates.length - 1].date;
    const endYear = last.slice(0, 4);
    const endMonth = last.slice(5, 7);
    const start =
      kpiWindow === "all"
        ? first
        : kpiWindow === "ytd"
          ? `${endYear}-01-01`
          : `${endYear}-${endMonth}-01`;
    const inWindow = dates.filter(
      (d) => d.date.slice(0, 10) >= start.slice(0, 10),
    );
    const days = inWindow.length;
    const months = new Set(inWindow.map((d) => d.date.slice(0, 7))).size;
    const monthYear = (iso: string) => {
      const d = isoToDate(iso);
      return d
        ? new Intl.DateTimeFormat("en", {
            month: "short",
            year: "numeric",
          }).format(d)
        : iso;
    };
    const fullDate = (iso: string) => {
      const d = isoToDate(iso);
      return d
        ? new Intl.DateTimeFormat("en", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }).format(d)
        : iso;
    };
    return {
      range:
        kpiWindow === "month"
          ? monthYear(last)
          : `${monthYear(start)} – ${monthYear(last)}`,
      count:
        kpiWindow === "month"
          ? `${days} ${days === 1 ? "day" : "days"}`
          : `${months} ${months === 1 ? "month" : "months"}`,
      fullRange: `${fullDate(start)} – ${fullDate(last)}`,
    };
  }, [dashboard, kpiWindow]);

  /* True while any dataset on the page is loading — drives the Refresh spin. */
  const refreshing =
    dashLoading ||
    kpiCutLoading ||
    dayOfWeek.loading ||
    monthly.loading ||
    groupTransient.loading ||
    leadTimes.loading ||
    showup.loading;

  const kpis =
    kpiWindow === "all" ? dashboard?.kpis : kpiCut?.kpis;
  const kpiLoading = kpiWindow === "all" ? dashLoading : kpiCutLoading;
  const kpiError = kpiWindow === "all" ? null : kpiCutError;
  const kpiSource = kpiWindow === "all" ? dashboard : kpiCut;

  /* Sparkline series for the KPI cards — from the same period as the KPI.
     RevPAR uses the daily occupancy capacity so the card's trend measures
     the same ratio as its headline figure. */
  const sparks = useMemo(() => {
    const adr = (kpiSource?.monthly ?? []).map((m) => m.adr ?? 0);
    const revenue = (kpiSource?.monthly ?? []).map((m) => m.revenue ?? 0);
    const occupancy = (kpiSource?.occupancy ?? [])
      .filter((o) => o.capacity > 0)
      .map((o) => (o.rooms / o.capacity) * 100);
    const revpar = (kpiSource?.monthly ?? []).flatMap((month) => {
      const days = (kpiSource?.occupancy ?? []).filter(
        (o) => o.date.slice(0, 7) === month.month,
      );
      const capacityNights = days.reduce((sum, day) => sum + day.capacity, 0);
      return capacityNights > 0 && month.revenue != null
        ? [month.revenue / capacityNights]
        : [];
    });
    return { adr, occupancy, revpar, revenue };
  }, [kpiSource]);

  /* Context facts — derived, never invented. Uses the same cut as the KPI
     strip, so RevPAR and revenue always describe the same period. */
  const context = useMemo(() => {
    if (!kpis) return null;
    const revpar =
      kpis.capacity > 0 && kpis.nights > 0
        ? kpis.revenue / (kpis.capacity * kpis.nights)
        : null;
    return { revpar };
  }, [kpis]);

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

  /* Weekend vs midweek gap in rooms sold — Saturday and Sunday are the
     amber bars in the weekday chart, so the caption must use the same two
     days. */
  const weekendGap = useMemo(() => {
    const rows = dayOfWeek.data?.rows ?? [];
    if (rows.length < 7) return null;
    const mean = (xs: typeof rows) =>
      xs.length ? xs.reduce((a, r) => a + r.avg_rooms, 0) / xs.length : null;
    const weekend = mean(
      rows.filter((r) => r.day === "Saturday" || r.day === "Sunday"),
    );
    const midweek = mean(
      rows.filter((r) => r.day !== "Saturday" && r.day !== "Sunday"),
    );
    if (weekend == null || midweek == null) return null;
    return weekend - midweek;
  }, [dayOfWeek.data]);

  /* Month by month: monthly summary + show-up rate joined by month. */
  const scorecard = useMemo(() => {
    const monthlyRows = monthly.data?.rows ?? [];
    const showupRows = showup.data?.rows ?? [];
    return [...monthlyRows]
      .sort((a, b) => a.month - b.month)
      .map((row) => ({
        ...row,
        showup: showupRows.find((u) => u.month === row.month) ?? null,
      }));
  }, [monthly.data, showup.data]);

  const scorecardLoading = monthly.loading || showup.loading;

  /* When the backend is down, all seven datasets fail with the same
     "cannot reach the API" error — one page-level banner instead of seven
     stacked alerts. Individual inline notes stay for run-time failures
     of a single dataset. */
  const allOffline = Boolean(
    dashError &&
      (kpiWindow === "all" || kpiCutError) &&
      dayOfWeek.error &&
      monthly.error &&
      groupTransient.error &&
      leadTimes.error &&
      showup.error,
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" />

      {allOffline ? (
        <Alert className="border-warn/40 bg-warn/[0.04]">
          <WifiOff className="text-warn-ink" />
          <AlertTitle className="text-foreground">
            The backend is offline
          </AlertTitle>
          <AlertDescription className="text-muted-foreground">
            Cannot reach the API at {API_BASE} — every figure on this page
            comes from it. Start the FastAPI backend, then press Refresh.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {dashError ? <ErrorNote message={dashError} /> : null}
          {kpiError ? <ErrorNote message={kpiError} /> : null}
        </>
      )}

      {/* ── KPI period — controls the strip directly below ──────── */}
      <div className="flex flex-wrap items-center gap-2.5">
        <ToggleGroup
          ariaLabel="KPI period"
          options={[
            { value: "all", label: "All time" },
            { value: "ytd", label: "This year" },
            { value: "month", label: "This month" },
          ]}
          value={kpiWindow}
          onChange={(v) => setKpiWindow(v as "all" | "ytd" | "month")}
          className="w-fit"
        />
        {kpiPeriod ? (
          <div
            role="note"
            aria-label={`KPI period: ${kpiPeriod.fullRange} — ${kpiPeriod.count}. Charts below keep the full data window.`}
            title={`KPI strip: ${kpiPeriod.fullRange} (${kpiPeriod.count}). The charts and month-of-year tables below keep the full data window.`}
            className="flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] text-muted-foreground"
          >
            <CalendarRange className="size-3.5 shrink-0 text-primary" />
            <span className="whitespace-nowrap tabular-nums text-foreground">
              {kpiPeriod.range}
            </span>
            <span aria-hidden="true" className="text-muted-foreground/50">
              —
            </span>
            <span className="whitespace-nowrap tabular-nums">
              {kpiPeriod.count}
            </span>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setRefreshKey((k) => k + 1)}
          disabled={refreshing}
          aria-label="Refresh data"
          title="Refresh — re-query the warehouse now"
          className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-colors hover:bg-muted/60 disabled:opacity-50"
        >
          <RefreshCw className={cn("size-4", refreshing && "animate-spin")} />
        </button>
      </div>

      {/* ── How are we doing? — KPI strip ───────────────────────── */}
      {kpiLoading ? (
        <StatGridSkeleton cells={4} />
      ) : kpis ? (
        <StatGrid>
          <StatCard
            label="ADR"
            value={formatEuro(kpis.adr, { decimals: 2 })}
            sub="Average rate per night sold"
            sparkline={sparks.adr}
          />
          <StatCard
            label="Occupancy"
            value={formatPercent(kpis.occupancy_pct)}
            sub={`Of ${formatNumber(kpis.capacity)} rooms`}
            sparkline={sparks.occupancy.slice(-120)}
          />
          <StatCard
            label="RevPAR"
            value={
              context?.revpar != null
                ? formatEuro(context.revpar, { decimals: 2 })
                : "—"
            }
            dominant
            highlight
            sparkline={sparks.revpar}
          />
          <StatCard
            label="Revenue"
            value={formatEuro(kpis.revenue, { compact: true })}
            sub={`over ${kpiPeriod?.count ?? "the selected period"}`}
            sparkline={sparks.revenue}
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
              <>
                <MonthlyRevenueChart data={dashboard.monthly} />
                <p className="mt-2 text-xs text-muted-foreground">
                  Calendar months in the data window — bars are realised
                  revenue, the line is ADR.
                </p>
              </>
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
              <>
                <SegmentPieChart data={segments} />
                <p className="mt-3 text-xs text-muted-foreground">
                  Share of realised revenue in the data window.
                </p>
              </>
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No segment data yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Cancellations — the occupancy story, below the revenue story ── */}
      {kpis ? (
        <Card>
          <CardContent className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="flex items-baseline gap-3">
                <p className="text-[13px] font-medium text-muted-foreground">
                  Cancellation rate
                </p>
                <p className="text-[26px] font-semibold tracking-tight tabular-nums text-down">
                  {formatPercent(kpis.cancellation_pct)}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Of booked room-nights cancelled
              </p>
            </div>
            <div className="mt-4">
              <div
                role="progressbar"
                aria-label="Cancellation rate"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Number(kpis.cancellation_pct.toFixed(1))}
                className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-down transition-[width] duration-500"
                  style={{
                    width: `${Math.min(Math.max(kpis.cancellation_pct, 0), 100)}%`,
                  }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-muted-foreground">
                <span>0%</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100%</span>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* ── When are we full? ────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>When are we full?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              One year at a time — the charts share the same year switch
            </p>
            {occupancyYears.length > 0 && selectedOccupancyYear != null ? (
              <ToggleGroup
                ariaLabel="Year"
                options={occupancyYears.map((y) => ({
                  value: String(y),
                  label: String(y),
                }))}
                value={String(selectedOccupancyYear)}
                onChange={(v) => setOccupancyYear(Number(v))}
                className="w-fit"
              />
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div>
              <p className="mb-2 text-[13px] font-medium text-foreground">
                Daily occupancy
              </p>
              {dashLoading ? (
                <ChartSkeleton height={320} />
              ) : dashboard &&
                selectedOccupancyYear != null &&
                dashboard.occupancy.length > 0 ? (
                <>
                  <OccupancyScatterChart
                    data={dashboard.occupancy}
                    year={selectedOccupancyYear}
                  />
                  <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                    Daily rooms sold as a share of capacity in{" "}
                    {selectedOccupancyYear}; the dashed line is the year
                    average. Only months inside the data window are shown.
                  </p>
                </>
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  No occupancy data yet.
                </p>
              )}
            </div>
            <div>
              <p className="mb-2 text-[13px] font-medium text-foreground">
                Rooms sold by weekday
              </p>
              {!allOffline && dayOfWeek.error ? <ErrorNote message={dayOfWeek.error} /> : null}
              {dayOfWeek.loading ? (
                <ChartSkeleton height={300} />
              ) : dayOfWeek.data && dayOfWeek.data.rows.length > 0 ? (
                <>
                  <DayOfWeekChart data={dayOfWeek.data.rows} />
                  {weekendGap != null ? (
                    <p className="mt-3 text-xs text-muted-foreground">
                      In {selectedOccupancyYear}, weekends (Sat–Sun) average{" "}
                      {Math.abs(Math.round(weekendGap)) <= 1
                        ? "about the same as"
                        : Math.round(weekendGap) > 0
                          ? `~${Math.round(weekendGap)} more rooms than`
                          : `~${Math.abs(Math.round(weekendGap))} fewer rooms than`}{" "}
                      weekdays.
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
          <div>
            {!allOffline && monthly.error ? <ErrorNote message={monthly.error} /> : null}
            {!allOffline && showup.error ? <ErrorNote message={showup.error} /> : null}
            <p className="mb-2 text-[13px] font-medium text-foreground">
              Average by month of year
            </p>
            {scorecardLoading ? (
              <TableSkeleton rows={12} />
            ) : scorecard.length > 0 ? (
              <>
                <Table scrollLabel="Month-of-year scorecard">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Month</TableHead>
                      <TableHead className="text-right">Avg occupancy</TableHead>
                      <TableHead className="text-right">Avg ADR</TableHead>
                      <TableHead className="text-right">Show-up rate</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scorecard.map((row) => (
                      <TableRow key={row.month}>
                        <TableCell className="font-medium">
                          {row.month_name}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatPercent(row.avg_occ_pct)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.avg_adr != null
                            ? formatEuro(row.avg_adr, { decimals: 2 })
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {row.showup?.showup_rate != null
                            ? formatPercent(row.showup.showup_rate * 100)
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <p className="mt-3 text-xs text-muted-foreground">
                  Month-of-year averages over the full data window. Show-up
                  rate is the share of on-the-books bookings 7+ days out that
                  finally arrived — the input Overbooking works from.
                </p>
              </>
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No monthly data yet.
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 text-[13px] font-medium text-foreground">
              Group share by month
            </p>
            {!allOffline && groupTransient.error ? (
              <ErrorNote message={groupTransient.error} />
            ) : null}
            {groupTransient.loading ? (
              <ChartSkeleton height={300} />
            ) : groupTransient.data &&
              groupTransient.data.rows.length > 0 ? (
              <>
                <GroupTransientChart data={groupTransient.data.rows} />
                <p className="mt-2 text-xs text-muted-foreground">
                  Group revenue as a share of each month-of-year&apos;s total;
                  the rest is transient and other.
                </p>
              </>
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No group data yet.
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 text-[13px] font-medium text-foreground">
              Booking lead time
            </p>
            {!allOffline && leadTimes.error ? <ErrorNote message={leadTimes.error} /> : null}
            {leadTimes.loading ? (
              <ChartSkeleton height={260} />
            ) : leadTimes.data && leadTimes.data.rows.length > 0 ? (
              <>
                <LeadTimeChart data={leadTimes.data.rows} />
                <p className="mt-2 text-xs text-muted-foreground">
                  Median days between booking and arrival, by segment.
                </p>
              </>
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
