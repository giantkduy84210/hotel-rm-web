"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BedDouble, CalendarDays, Gauge, Tag, Wallet } from "lucide-react";
import { fetchDecisions, fetchOverview } from "@/lib/api";
import type { MonthAhead, MonthKpi, OverviewData, SavedDecision } from "@/lib/types";
import { formatEuro } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip, type Tone } from "@/components/decision/kit";
import { RevparYearChart } from "@/components/charts/revpar-year-chart";
import { cn } from "cn";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function monthName(ym: string) {
  return `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
}

function pct(now: number, before: number) {
  return ((now - before) / before) * 100;
}

function signed(n: number, digits = 1) {
  return `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)}`;
}

function nightLabel(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** One sentence on what drove last month: the rate, the rooms sold, or both. */
function lastMonthReading(now: MonthKpi, before: MonthKpi) {
  const rp = pct(now.revpar, before.revpar);
  const rate = pct(now.adr, before.adr);
  const occ = now.occupancy_pct - before.occupancy_pct;
  const dir = rp >= 0 ? "rose" : "fell";
  const why =
    Math.abs(occ) < 1
      ? `${rate >= 0 ? "a higher" : "a lower"} average rate, with the hotel as full as a year before`
      : Math.abs(rate) < 1
        ? `${occ >= 0 ? "more" : "fewer"} rooms sold at about the same rate`
        : `${rate >= 0 ? "a higher" : "a lower"} rate and ${occ >= 0 ? "more" : "fewer"} rooms sold`;
  return `Revenue per room ${dir} ${Math.abs(rp).toFixed(1)}%, from ${why}.`;
}

/** What last year's month suggests for this year's decisions. */
function monthAdvice(m: MonthAhead): { tone: Tone; text: string } {
  const occ = m.last_year?.occupancy_pct ?? 0;
  if (m.full_nights_last_year >= 10) return { tone: "warn", text: "Often full: hold the rate" };
  if (occ < 75) return { tone: "good", text: "Rooms to fill: welcome groups" };
  return { tone: "neutral", text: "Some full nights: check each" };
}

export function DashboardView() {
  const { hotel, hydrated } = useSelectedHotel();
  const router = useRouter();
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<SavedDecision[] | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    /* eslint-disable react-hooks/set-state-in-effect -- clear the previous hotel's figures while the new ones load */
    setData(null);
    setError(null);
    setDecisions(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    fetchDecisions(hotel, 8)
      .then((d) => live && setDecisions(d.decisions))
      .catch(() => live && setDecisions([]));
    fetchOverview(hotel)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e instanceof Error ? e.message : "Could not load the overview."));
    return () => {
      live = false;
    };
  }, [hotel, hydrated]);

  const now = data?.last_month.now;
  const before = data?.last_month.year_before;
  const thisYear = data ? Number(data.today.slice(0, 4)) : 2017;
  const lastMonthName = data ? MONTH_NAMES[Number(data.last_month.month.slice(5, 7)) - 1] : "";

  return (
    <div className="space-y-8">
      <PageHeader title="Overview" subtitle="How last month went, what is coming, and where to act." />
      {error ? <ErrorNote message={error} /> : null}

      {/* 1 ── Last month against the same month a year earlier ───────── */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold text-foreground">
          {data ? `${lastMonthName} ${thisYear} against ${lastMonthName} ${thisYear - 1}` : "Last month"}
        </h2>
        {!now || !before ? (
          <StatGridSkeleton cells={4} />
        ) : (
          <>
            <StatGrid>
              <StatCard
                label="Revenue per room"
                accent="blue"
                icon={<Gauge className="size-4" aria-hidden="true" />}
                value={formatEuro(now.revpar, { decimals: 2 })}
                sub={`${signed(pct(now.revpar, before.revpar))}% on ${formatEuro(before.revpar, { decimals: 2 })}`}
                tone={now.revpar >= before.revpar ? "positive" : "negative"}
                dominant
                highlight
              />
              <StatCard
                label="Average rate"
                accent="violet"
                icon={<Tag className="size-4" aria-hidden="true" />}
                value={formatEuro(now.adr, { decimals: 2 })}
                sub={`${signed(pct(now.adr, before.adr))}% on ${formatEuro(before.adr, { decimals: 2 })}`}
              />
              <StatCard
                label="Rooms sold"
                accent="green"
                icon={<BedDouble className="size-4" aria-hidden="true" />}
                value={`${now.occupancy_pct.toFixed(1)}%`}
                progress={now.occupancy_pct}
                sub={`${signed(now.occupancy_pct - before.occupancy_pct)} points on ${before.occupancy_pct.toFixed(1)}%`}
              />
              <StatCard
                label="Room revenue"
                accent="amber"
                icon={<Wallet className="size-4" aria-hidden="true" />}
                value={formatEuro(now.revenue, { compact: true })}
                sub={`${signed(pct(now.revenue, before.revenue))}% on ${formatEuro(before.revenue, { compact: true })}`}
              />
            </StatGrid>
            <p className="text-[14px] text-foreground/80">{lastMonthReading(now, before)}</p>
          </>
        )}
      </section>

      {/* 2 ── The coming four weeks ─────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold text-foreground">The coming four weeks</h2>
        {!data ? (
          <ChartSkeleton height={120} />
        ) : (
          <Card>
            <CardContent className="grid gap-6 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)] lg:items-center">
              <div className="space-y-5">
                <div className="flex flex-wrap gap-8">
                  {[
                    { n: data.coming.full, label: "full nights", hint: "95% of rooms or more", cls: "text-red-700 dark:text-red-300" },
                    { n: data.coming.busy, label: "busy nights", hint: "70–95%", cls: "text-amber-700 dark:text-amber-300" },
                    { n: data.coming.quiet, label: "quiet nights", hint: "under 70%", cls: "text-emerald-700 dark:text-emerald-300" },
                  ].map((c) => (
                    <div key={c.label}>
                      <p className={cn("text-[32px] font-semibold leading-none tabular-nums", c.cls)}>{c.n}</p>
                      <p className="mt-1 text-[14px] text-foreground">{c.label}</p>
                      <p className="text-[12px] text-muted-foreground">{c.hint}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[14px] text-foreground/80">
                  {data.coming.first_full
                    ? `First full night: ${nightLabel(data.coming.first_full)}.`
                    : "No full night expected: rooms are there to fill; groups are welcome."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <QuickLink href="/nights" icon={<CalendarDays className="size-4" />}>Coming nights</QuickLink>
                  <QuickLink href="/booking-limits?month=9" icon={<BedDouble className="size-4" />}>Booking limits</QuickLink>
                </div>
              </div>
              <NightsCalendar strip={data.coming.strip} capacity={data.coming.capacity} />
            </CardContent>
          </Card>
        )}
      </section>

      {/* 3 ── The months ahead, as they went last year ──────────────── */}
      <section className="space-y-3">
        <div>
          <h2 className="text-[16px] font-semibold text-foreground">The months ahead, as they went last year</h2>
          <p className="text-[13px] text-muted-foreground">
            The starting point for each month&apos;s rate, group quotes and booking limit. Figures are from {thisYear - 1}, except arrivals, which are typical for the month:
            of 100 bookings still held a week before the night, how many arrive.
          </p>
        </div>
        {!data ? (
          <ChartSkeleton height={260} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.months_ahead.map((m) => {
              const advice = monthAdvice(m);
              const mm = Number(m.month.slice(5, 7));
              const ly = m.last_year;
              return (
                <div key={m.month} className="flex flex-col rounded-2xl border bg-card shadow-card">
                  <div className="space-y-2 border-b px-5 py-4">
                    <p className="text-[15px] font-semibold text-foreground">{monthName(m.month)}</p>
                    <Chip tone={advice.tone}>{advice.text}</Chip>
                  </div>
                  <dl className="flex-1 divide-y text-[14px]">
                    {[
                      { k: "Revenue per room", v: ly ? formatEuro(ly.revpar, { decimals: 2 }) : "—" },
                      { k: "Average rate", v: ly ? formatEuro(ly.adr, { decimals: 2 }) : "—" },
                      { k: "Rooms sold", v: ly ? `${ly.occupancy_pct.toFixed(0)}%` : "—" },
                      { k: "Full nights", v: `${m.full_nights_last_year} of ${m.days}` },
                      { k: "Revenue from groups", v: m.group_pct != null ? `${m.group_pct.toFixed(0)}%` : "—" },
                      { k: "Arrive per 100 booked", v: `${m.arrive_per_100} in 100` },
                    ].map((r) => (
                      <div key={r.k} className="flex items-center justify-between gap-3 px-5 py-2.5">
                        <dt className="text-foreground/80">{r.k}</dt>
                        <dd className="shrink-0 font-semibold tabular-nums text-foreground">{r.v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="grid grid-cols-2 gap-2 border-t px-4 py-3">
                    <QuickLink href={`/pricing?month=${mm}`} className="justify-between">Set rate</QuickLink>
                    <QuickLink href={`/booking-limits?month=${mm}`} className="justify-between">Set limit</QuickLink>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4 ── This year against last year, month by month ───────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Revenue per room by month</CardTitle>
          <p className="text-[13px] text-muted-foreground">
            {thisYear} beside {thisYear - 1}. Click a coming month to set its rate.
          </p>
        </CardHeader>
        <CardContent>
          {!data ? (
            <ChartSkeleton height={280} />
          ) : (
            <RevparYearChart
              data={data.by_month}
              thisYear={thisYear}
              onPickMonth={(m) => {
                if (m >= 9) router.push(`/pricing?month=${m}`);
              }}
            />
          )}
        </CardContent>
      </Card>
      {/* 5 ── What the team has decided ────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold text-foreground">Recent decisions</h2>
        {decisions == null ? null : decisions.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-3 text-[14px] text-muted-foreground">
            Nothing saved yet. Press <b className="text-foreground">Save decision</b> on a planning screen to keep it here for the team.
          </p>
        ) : (
          <div className="divide-y rounded-2xl border bg-card shadow-card">
            {decisions.map((d) => (
              <div key={d.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3">
                <p className="min-w-0 text-[14px] text-foreground">
                  <span className="mr-2 rounded-md bg-muted px-1.5 py-0.5 text-[12px] font-medium text-muted-foreground">{d.screen}</span>
                  {d.summary}
                </p>
                <p className="shrink-0 text-[12px] text-muted-foreground">
                  {d.saved_by ?? "—"} · {new Date(d.saved_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

    </div>
  );
}

function QuickLink({ href, icon, children, className }: { href: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("group inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary-ink", className)}
    >
      {icon}
      {children}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

const LEVEL_CELL = {
  busy: "bg-red-100 text-red-900 hover:bg-red-200 dark:bg-red-500/20 dark:text-red-100",
  normal: "bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-100",
  quiet: "bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-100",
} as const;

/** The coming nights as a calendar, weeks in rows, coloured by how full. */
function NightsCalendar({ strip, capacity }: { strip: OverviewData["coming"]["strip"]; capacity: number }) {
  if (strip.length === 0) return null;
  const first = new Date(`${strip[0].date}T00:00:00`);
  const offset = (first.getDay() + 6) % 7; // Monday first
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-muted-foreground">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1.5">
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad${i}`} />
        ))}
        {strip.map((n) => (
          <Link
            key={n.date}
            href="/nights"
            title={`${nightLabel(n.date)}: ${n.rooms} of ${capacity} rooms`}
            className={cn("flex h-9 items-center justify-center rounded-md text-[13px] font-semibold tabular-nums transition-colors", LEVEL_CELL[n.level])}
          >
            {Number(n.date.slice(8, 10))}
          </Link>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-muted-foreground">Red full, amber busy, green quiet. Point at a night for the rooms expected.</p>
    </div>
  );
}
