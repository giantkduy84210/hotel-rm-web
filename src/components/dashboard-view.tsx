"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BedDouble, CalendarRange, Database, Gauge, LineChart, RefreshCw, SlidersHorizontal, Tag, Wallet, WifiOff } from "lucide-react";
import {
  API_BASE,
  fetchDashboard,
  fetchDayOfWeek,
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
import { CountValue, ProgressFill, StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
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
    dayOfWeek.loading;

  const kpis =
    kpiWindow === "all" ? dashboard?.kpis : kpiCut?.kpis;
  const kpiLoading = kpiWindow === "all" ? dashLoading : kpiCutLoading;
  const kpiError = kpiWindow === "all" ? null : kpiCutError;
  const kpiSource = kpiWindow === "all" ? dashboard : kpiCut;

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

  /* Donut: keep named segments ≥1% of revenue, fold the rest into "Other".
     Uses the KPI period cut, so the mix matches the selected tab. */
  const segments = useMemo<SegmentRow[]>(() => {
    if (!kpiSource) return [];
    const total = kpiSource.segments.reduce((acc, s) => acc + (s.revenue ?? 0), 0);
    if (total <= 0) return kpiSource.segments;
    const major = kpiSource.segments.filter((s) => (s.revenue ?? 0) / total >= 0.01);
    const rest = kpiSource.segments
      .filter((s) => (s.revenue ?? 0) / total < 0.01)
      .reduce((acc, s) => acc + (s.revenue ?? 0), 0);
    return rest > 0 ? [...major, { segment: "Other", revenue: rest }] : major;
  }, [kpiSource]);

  /* When the backend is down, all datasets fail with the same "cannot
     reach the API" error — one page-level banner instead of stacked
     alerts. Individual inline notes stay for run-time failures of a
     single dataset. */
  const allOffline = Boolean(
    dashError &&
      (kpiWindow === "all" || kpiCutError) &&
      dayOfWeek.error,
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle="How the hotel has done: revenue, rate, rooms sold and who books." />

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
            key={kpiWindow}
            role="note"
            aria-label={`KPI period: ${kpiPeriod.fullRange} — ${kpiPeriod.count}. Charts below keep the full data window.`}
            title={`KPI strip: ${kpiPeriod.fullRange} (${kpiPeriod.count}). The charts and month-of-year tables below keep the full data window.`}
            className="flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] text-muted-foreground animate-in fade-in slide-in-from-left-2 duration-300"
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
          className="group ml-auto flex size-9 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground transition-all hover:border-primary/50 hover:text-primary active:scale-90 disabled:opacity-50"
        >
          <RefreshCw
            className={cn(
              "size-4 transition-transform duration-500 group-hover:rotate-180",
              refreshing && "animate-spin",
            )}
          />
        </button>
      </div>

      {/* ── How are we doing? — KPI strip ───────────────────────── */}
      {kpiLoading ? (
        <StatGridSkeleton cells={4} />
      ) : kpis ? (
        <StatGrid>
          <StatCard
            label="ADR"
                        accent="violet"
            icon={<Tag className="size-4" aria-hidden="true" />}
            count={{ value: kpis.adr, format: (n) => formatEuro(n, { decimals: 2 }) }}
            value={formatEuro(kpis.adr, { decimals: 2 })}
            sub="Average rate per night sold"
          />
          <StatCard
            label="Occupancy"
                        accent="green"
            progress={kpis.occupancy_pct}
            delay={70}
            icon={<BedDouble className="size-4" aria-hidden="true" />}
            count={{ value: kpis.occupancy_pct, format: (n) => formatPercent(n) }}
            value={formatPercent(kpis.occupancy_pct)}
            sub={`Of ${formatNumber(kpis.capacity)} rooms`}
          />
          <StatCard
            label="RevPAR"
                        accent="blue"
            delay={140}
            icon={<Gauge className="size-4" aria-hidden="true" />}
            count={
              context?.revpar != null
                ? { value: context.revpar, format: (n) => formatEuro(n, { decimals: 2 }) }
                : undefined
            }
            value={
              context?.revpar != null
                ? formatEuro(context.revpar, { decimals: 2 })
                : "—"
            }
            dominant
            highlight
          />
          <StatCard
            label="Revenue"
                        accent="amber"
            delay={210}
            icon={<Wallet className="size-4" aria-hidden="true" />}
            count={{ value: kpis.revenue, format: (n) => formatEuro(n, { compact: true }) }}
            value={formatEuro(kpis.revenue, { compact: true })}
            sub={`over ${kpiPeriod?.count ?? "the selected period"}`}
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
            {kpiLoading ? (
              <ChartSkeleton height={320} />
            ) : kpiSource ? (
              <MonthlyRevenueChart data={kpiSource.monthly} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No monthly data for this period.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Revenue by segment</CardTitle>
          </CardHeader>
          <CardContent>
            {kpiLoading ? (
              <ChartSkeleton height={240} />
            ) : segments.length > 0 ? (
              <SegmentPieChart data={segments} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No segment data for this period.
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
                  <CountValue
                    value={kpis.cancellation_pct}
                    format={(n) => formatPercent(n)}
                  />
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
                className="relative h-3 w-full overflow-hidden rounded-full bg-muted"
              >
                <ProgressFill
                  pct={kpis.cancellation_pct}
                  className="bg-gradient-to-r from-down/60 to-down"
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
          <div className="flex flex-wrap items-center justify-end gap-3">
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
                <OccupancyScatterChart
                  data={dashboard.occupancy}
                  year={selectedOccupancyYear}
                />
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
                <DayOfWeekChart data={dayOfWeek.data.rows} />
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  No day-of-week data yet.
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Decide next ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {DECIDE_NEXT.map((item, i) => (
          <Link
            key={item.href}
            href={item.href}
            style={{ animationDelay: `${i * 80}ms`, animationFillMode: "backwards" }}
            className="group relative overflow-hidden rounded-xl border bg-card p-5 shadow-card transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 hover:-translate-y-1 hover:border-primary/50 hover:shadow-pop active:scale-[0.98]"
          >
            {/* soft wash that rises from the bottom on hover */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 translate-y-full bg-gradient-to-t from-primary/10 to-transparent transition-transform duration-500 group-hover:translate-y-0"
            />
            <div className="relative flex items-start justify-between gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-all duration-300 group-hover:scale-110 group-hover:-rotate-6 group-hover:bg-primary group-hover:text-primary-foreground">
                <item.icon className="size-5" />
              </span>
              <span className="flex size-7 items-center justify-center rounded-full border text-muted-foreground transition-all duration-300 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
                <ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
              </span>
            </div>
            <p className="relative mt-3 text-[15px] font-semibold text-foreground">
              {item.title}
            </p>
            <p className="relative mt-0.5 text-[13px] text-muted-foreground">{item.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
