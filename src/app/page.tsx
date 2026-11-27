"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BedDouble,
  CalendarX2,
  Layers,
  LineChart as LineChartIcon,
  Tag,
} from "lucide-react";
import { fetchDashboard, fetchHotels, fetchOlap } from "@/lib/api";
import type { DashboardData, Hotel, OlapLevel, OlapResponse } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent, isoToDate } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { KpiCard } from "@/components/kpi-card";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, KpiGridSkeleton, TableSkeleton } from "@/components/loading";
import { MonthlyRevenueChart } from "@/components/charts/monthly-revenue-chart";
import { SegmentPieChart } from "@/components/charts/segment-pie-chart";
import { OccupancyScatterChart } from "@/components/charts/occupancy-scatter-chart";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Badge } from "@/components/ui/badge";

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

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeHotel
              ? `${activeHotel.name} · ${activeHotel.city} · capacity ${formatNumber(activeHotel.capacity)} rooms`
              : "Hotel performance across the full analysis window"}
            {dataWindow ? ` · ${dataWindow}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="w-full sm:w-[260px]"
          />
        </div>
      </div>

      {dashError ? <ErrorNote message={dashError} /> : null}

      {dashLoading ? (
        <KpiGridSkeleton />
      ) : kpis ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Revenue"
            value={formatEuro(kpis.revenue)}
            sub="Realised revenue, kept bookings"
            hint="Total room revenue from bookings that were not cancelled, across the whole analysis window."
            icon={LineChartIcon}
          />
          <KpiCard
            title="ADR"
            value={formatEuro(kpis.adr, { decimals: 2 })}
            sub="Revenue per kept room-night"
            hint="Average Daily Rate — revenue divided by the number of kept (not cancelled) room-nights."
            icon={Tag}
          />
          <KpiCard
            title="Occupancy"
            value={formatPercent(kpis.occupancy_pct)}
            sub={`Kept nights / ${formatNumber(kpis.capacity)} rooms × ${formatNumber(kpis.nights)} nights`}
            hint="Share of available room-nights that were actually sold. Hover the daily occupancy chart below for night-level detail."
            icon={BedDouble}
          />
          <KpiCard
            title="Cancellation rate"
            value={formatPercent(kpis.cancellation_pct)}
            sub="Cancelled share of booking-nights"
            hint="Room-nights cancelled as a share of all booked room-nights — the risk that drives the M4 overbooking policy."
            icon={CalendarX2}
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Monthly revenue and ADR</CardTitle>
            <CardDescription>
              Realised revenue (bars, left axis) and average daily rate (line, right
              axis)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {dashLoading ? (
              <ChartSkeleton height={340} />
            ) : dashboard ? (
              <MonthlyRevenueChart data={dashboard.monthly} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No monthly data available.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Revenue by segment</CardTitle>
            <CardDescription>Kept booking-nights by market segment</CardDescription>
          </CardHeader>
          <CardContent className="h-[420px]">
            {dashLoading ? (
              <ChartSkeleton height={340} />
            ) : dashboard && dashboard.segments.length > 0 ? (
              <SegmentPieChart data={dashboard.segments} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No segment data available.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily occupancy</CardTitle>
          <CardDescription>
            Rooms sold as a share of capacity, colored by season (High = Jun–Aug,
            Shoulder = Mar–May and Sep–Oct, Low = Nov–Feb)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {dashLoading ? (
            <ChartSkeleton height={320} />
          ) : dashboard && dashboard.occupancy.length > 0 ? (
            <OccupancyScatterChart data={dashboard.occupancy} />
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              No occupancy data available.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="size-4 text-primary" />
            OLAP analysis
          </CardTitle>
          <CardDescription>
            Slice and dice revenue, kept room-nights and ADR straight from the
            room-night fact table — choose how to roll up and which segment to
            focus on.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Aggregate by</Label>
              <Select value={level} onValueChange={(v) => { if (v) setLevel(v); }}>
                <SelectTrigger className="h-10 w-full font-medium" aria-label="Aggregation level">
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
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Market segment</Label>
              <Select
                value={segment}
                onValueChange={(v) => setSegment(v ?? "all")}
              >
                <SelectTrigger className="h-10 w-full font-medium" aria-label="Market segment">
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
          </div>

          {olapError ? <ErrorNote message={olapError} /> : null}
          {olapLoading ? (
            <TableSkeleton rows={6} />
          ) : olap && olap.rows.length > 0 ? (
            <>
              <div className="max-h-72 overflow-y-auto rounded-lg border">
                <Table>
                  <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur">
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
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-muted-foreground">
                  Available segments:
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
              No rows for this level and segment combination.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
