"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BedDouble, CalendarDays, Gauge, Tag, Wallet } from "lucide-react";
import { fetchDecisions, fetchOverview } from "@/lib/api";
import type { MonthAhead, MonthKpi, OverviewData, SavedDecision } from "@/lib/types";
import { formatEuro } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { levelOf, useNightLevels, type Level, type NightLevels } from "@/hooks/use-night-levels";
import { NightLevelsLink } from "@/components/night-levels-setting";
import { StatCard, StatGrid } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, StatGridSkeleton } from "@/components/loading";
import { Card, CardContent } from "@/components/ui/card";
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

function nightLabel(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** Millions with two decimals, so a comparison like €1.12M against €1.03M stays readable. */
function millions(n: number) {
  return n >= 1_000_000 ? `€${(n / 1_000_000).toFixed(2)}M` : formatEuro(n);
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

/** Change against the same month a year earlier, said the way a person would:
    "Up 8.9% from €175.06". Green up, red down, plain when level. */
function Change({ change, unit, was }: { change: number; unit: "%" | "points"; was: string }) {
  const flat = Math.abs(change) < 0.5;
  if (flat) return <span>About the same as {was}</span>;
  const size = `${Math.abs(change).toFixed(1)}${unit === "%" ? "%" : " points"}`;
  return (
    <span>
      <span className={cn("font-semibold", change > 0 ? "text-up" : "text-down")}>{change > 0 ? "Up" : "Down"} {size}</span> from {was}
    </span>
  );
}

interface Next {
  /** What the figures say, with the hotel's own numbers. */
  why: string;
  /** What that means for the hotel. */
  means: string;
  /** What to do about it, and the button that does it. */
  text?: string;
  href?: string;
  cta?: string;
}

/** What last month suggests doing now. Each answer quotes the figures it rests
    on; nothing is said when the month gives no clear lead. */
function lastMonthNext(now: MonthKpi, before: MonthKpi, l: NightLevels, month: string): Next | null {
  const rate = pct(now.adr, before.adr);
  const occ = now.occupancy_pct - before.occupancy_pct;
  const rp = pct(now.revpar, before.revpar);
  if (now.occupancy_pct >= l.full)
    return {
      why: `${now.occupancy_pct.toFixed(1)}% of rooms sold in ${month}, above your full line of ${l.full}%.`,
      means: "Rooms ran out before guests did, so the rate is what can still grow.",
      text: "Set the coming months' rates with room to rise.",
      href: "/pricing",
      cta: "Rate for a month",
    };
  if (occ <= -1 && rate > 0)
    return {
      why: `The average rate rose ${rate.toFixed(1)}% while rooms sold fell ${Math.abs(occ).toFixed(1)} points.`,
      means: "Part of the rate gain was paid for in rooms.",
      text: "Look at how the coming weeks are filling before raising rates again.",
      href: "/forecast",
      cta: "Forecast",
    };
  if (rate <= -1 && occ >= 1 && rp < 0)
    return {
      why: `The average rate fell ${Math.abs(rate).toFixed(1)}% and rooms sold rose ${occ.toFixed(1)} points, yet revenue per room fell ${Math.abs(rp).toFixed(1)}%.`,
      means: "The extra rooms did not make up for the lower rate.",
      text: "Check the rate for the coming months before cutting again.",
      href: "/pricing",
      cta: "Rate for a month",
    };
  if (now.occupancy_pct < l.quiet)
    return {
      why: `${now.occupancy_pct.toFixed(1)}% of rooms sold in ${month}, under your quiet line of ${l.quiet}%.`,
      means: "Rooms left empty earn nothing, so a group at a lower rate still adds revenue.",
      text: "Quote the groups that ask.",
      href: "/group-quote",
      cta: "Group quote",
    };
  return null;
}

/** What the coming nights ask for, from how many are full or quiet and how far. */
function comingNext(
  strip: { date: string; level: Level; rooms: number }[],
  capacity: number,
  l: NightLevels,
  limitMonth: number,
): Next {
  const full = strip.filter((n) => n.level === "full");
  const quiet = strip.filter((n) => n.level === "quiet");
  const nights = (n: number) => `${n} ${n === 1 ? "night is" : "nights are"}`;
  if (full.length > 0) {
    const top = full.reduce((a, b) => (b.rooms > a.rooms ? b : a));
    return {
      why: `${nights(full.length)} expected at ${l.full}% of rooms or more, the busiest on ${nightLabel(top.date)} with ${top.rooms} of ${capacity} rooms.`,
      means: "On such a night a group takes rooms from guests who would pay the full rate, and a no-show leaves a room unsold.",
      text: "Check the booking limit for these nights, and quote groups at no less than the night's rate.",
      href: `/booking-limits?month=${limitMonth}`,
      cta: "Booking limits",
    };
  }
  if (quiet.length > 0) {
    const low = quiet.reduce((a, b) => (b.rooms < a.rooms ? b : a));
    return {
      why: `${nights(quiet.length)} expected under ${l.quiet}% of rooms, the quietest on ${nightLabel(low.date)} with ${low.rooms} of ${capacity} rooms.`,
      means: "Rooms that stay empty earn nothing, and no guest is displaced by a group on these nights.",
      text: "Quote the groups that ask.",
      href: "/group-quote",
      cta: "Group quote",
    };
  }
  return {
    why: `Every one of the ${strip.length} nights is expected between ${l.quiet}% and ${l.full}% of rooms.`,
    means: "None is close enough to full or empty to need a special step.",
    text: "Keep selling as usual.",
  };
}

/** The finding, what it means, and the next step with the button that does it. */
function NextStep({ next }: { next: Next }) {
  return (
    <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5 text-[14px] text-foreground">
      <p>
        <span className="mr-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Because</span>
        {next.why} <span className="text-foreground/80">{next.means}</span>
      </p>
      {next.text ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1">
            <span className="mr-1.5 text-[12px] font-semibold uppercase tracking-wide text-primary-ink">So</span>
            <span className="font-medium">{next.text}</span>
          </p>
          {next.href && next.cta ? <QuickLink href={next.href} primary>{next.cta}</QuickLink> : null}
        </div>
      ) : null}
    </div>
  );
}

const LEVEL_TEXT: Record<Level, string> = {
  full: "text-red-700 dark:text-red-300",
  busy: "text-amber-700 dark:text-amber-300",
  quiet: "text-emerald-700 dark:text-emerald-300",
};
const LEVEL_DOT: Record<Level, string> = { full: "bg-red-600", busy: "bg-amber-300", quiet: "bg-emerald-400" };
const LEVEL_CELL: Record<Level, string> = {
  full: "bg-red-600 text-white hover:bg-red-700",
  busy: "bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-100",
  quiet: "bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-100",
};
const LEVEL_CHIP: Record<Level, string> = {
  full: "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200",
  busy: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100",
  quiet: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100",
};

/** What last year's month suggests for this year, and the figures that say so. */
function monthAdvice(m: MonthAhead): { level: Level; text: string } {
  const n = m.full_nights_last_year;
  const of = `${n} of ${m.days} nights`;
  if (n * 3 >= m.days) return { level: "full", text: `${of} were full last year: demand beat the rooms, so hold the rate.` };
  if (n * 10 <= m.days)
    return { level: "quiet", text: `Only ${of} were full last year${m.last_year ? ` and ${m.last_year.occupancy_pct.toFixed(0)}% of rooms sold` : ""}: there is room for groups.` };
  return { level: "busy", text: `${of} were full last year: some nights fill, so check each night's limit.` };
}

function SectionHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <h2 className="text-[16px] font-semibold text-foreground">{title}</h2>
      {sub ? <p className="text-[13px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

export function DashboardView() {
  const { hotel, hydrated } = useSelectedHotel();
  const { levels } = useNightLevels();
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
    return () => {
      live = false;
    };
  }, [hotel, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    fetchOverview(hotel, levels.full)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e instanceof Error ? e.message : "Could not load the overview."));
    return () => {
      live = false;
    };
  }, [hotel, hydrated, levels.full]);

  const now = data?.last_month.now;
  const before = data?.last_month.year_before;
  const thisYear = data ? Number(data.today.slice(0, 4)) : 2017;
  const lastMonthName = data ? MONTH_NAMES[Number(data.last_month.month.slice(5, 7)) - 1] : "";

  /* The coming nights, read against the hotel's own idea of full and quiet. */
  const strip = (data?.coming.strip ?? []).map((n) => ({ ...n, level: levelOf(n.rooms, data?.coming.capacity ?? 0, levels) }));
  const count = (l: Level) => strip.filter((n) => n.level === l).length;
  const firstFull = strip.find((n) => n.level === "full")?.date ?? null;
  const limitMonth = Number((firstFull ?? data?.months_ahead[0]?.month ?? "2000-09").slice(5, 7));

  const next = data ? comingNext(strip, data.coming.capacity, levels, limitMonth) : null;
  const monthNext = now && before ? lastMonthNext(now, before, levels, lastMonthName) : null;

  const firstMonth = data?.coming.strip[0]?.date.slice(0, 7);
  const lastYearThen = data?.months_ahead.find((m) => m.month === firstMonth);
  /* Only when last year's month filled more nights than the forecast shows, which is when the average view misleads. */
  const averageNote =
    lastYearThen && lastYearThen.full_nights_last_year > count("full")
      ? `Expected rooms are an average, so more nights can fill than shown: last ${MONTH_NAMES[Number(firstMonth!.slice(5, 7)) - 1]}, ${lastYearThen.full_nights_last_year} of ${lastYearThen.days} did.`
      : null;

  const yearRows = data?.by_month ?? [];
  const both = yearRows.filter((r) => r.this_year != null && r.last_year != null);
  const ahead = both.filter((r) => (r.this_year as number) > (r.last_year as number)).length;
  const yearReading =
    both.length === 0
      ? null
      : ahead === both.length
        ? `${thisYear} is above ${thisYear - 1} in every month so far.`
        : ahead === 0
          ? `${thisYear} is below ${thisYear - 1} in every month so far.`
          : `${thisYear} is above ${thisYear - 1} in ${ahead} of ${both.length} months so far.`;

  return (
    <div className="space-y-8">
      <PageHeader title="Overview" subtitle="How last month went, what is coming, and where to act." />
      {error ? <ErrorNote message={error} /> : null}

      {/* 1 ── Last month against the same month a year earlier ───────── */}
      <section className="space-y-3">
        <SectionHead title={data ? `${lastMonthName} ${thisYear} against ${lastMonthName} ${thisYear - 1}` : "Last month"} />
        {!now || !before ? (
          <StatGridSkeleton cells={4} />
        ) : (
          <>
            <StatGrid className="grid-cols-2 gap-3 lg:gap-4">
              <StatCard
                plain
                label={<span>Revenue per room <span className="text-[11px] font-normal text-muted-foreground/80">RevPAR</span></span>}
                accent="blue"
                icon={<Gauge className="size-4" aria-hidden="true" />}
                value={formatEuro(now.revpar, { decimals: 2 })}
                sub={<Change change={pct(now.revpar, before.revpar)} unit="%" was={formatEuro(before.revpar, { decimals: 2 })} />}
                dominant
                highlight
              />
              <StatCard
                plain
                label={<span>Average rate <span className="text-[11px] font-normal text-muted-foreground/80">ADR</span></span>}
                accent="violet"
                icon={<Tag className="size-4" aria-hidden="true" />}
                value={formatEuro(now.adr, { decimals: 2 })}
                sub={<Change change={pct(now.adr, before.adr)} unit="%" was={formatEuro(before.adr, { decimals: 2 })} />}
              />
              <StatCard
                plain
                label={<span>Rooms sold <span className="text-[11px] font-normal text-muted-foreground/80">occupancy</span></span>}
                accent="green"
                icon={<BedDouble className="size-4" aria-hidden="true" />}
                value={`${now.occupancy_pct.toFixed(1)}%`}
                sub={<Change change={now.occupancy_pct - before.occupancy_pct} unit="points" was={`${before.occupancy_pct.toFixed(1)}%`} />}
              />
              <StatCard
                plain
                label="Room revenue"
                accent="amber"
                icon={<Wallet className="size-4" aria-hidden="true" />}
                value={millions(now.revenue)}
                sub={<Change change={pct(now.revenue, before.revenue)} unit="%" was={millions(before.revenue)} />}
              />
            </StatGrid>
            <p className="border-l-2 border-primary/50 pl-3 text-[14px] font-medium text-foreground">{lastMonthReading(now, before)}</p>
            {monthNext ? <NextStep next={monthNext} /> : null}
          </>
        )}
      </section>

      {/* 2 ── The coming four weeks ─────────────────────────────────── */}
      <section className="space-y-3">
        <SectionHead title="The coming four weeks" sub="Rooms expected to be sold each night." />
        {!data ? (
          <ChartSkeleton height={120} />
        ) : (
          <Card>
            <CardContent className="grid gap-6 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)] lg:items-start">
              <div className="space-y-5">
                <div className="flex flex-wrap gap-8">
                  {(
                    [
                      { l: "full", label: "full nights", hint: `${levels.full}% of rooms or more` },
                      { l: "busy", label: "busy nights", hint: `${levels.quiet}–${levels.full}%` },
                      { l: "quiet", label: "quiet nights", hint: `under ${levels.quiet}%` },
                    ] as { l: Level; label: string; hint: string }[]
                  ).map((c) => (
                    <div key={c.l}>
                      <p className={cn("text-[32px] font-semibold leading-none tabular-nums", count(c.l) === 0 ? "text-muted-foreground/50" : LEVEL_TEXT[c.l])}>{count(c.l)}</p>
                      <p className="mt-1 text-[14px] text-foreground">{c.label}</p>
                      <p className="text-[12px] text-muted-foreground">{c.hint}</p>
                    </div>
                  ))}
                </div>
                {averageNote ? <p className="text-[13px] text-muted-foreground">{averageNote}</p> : null}
                {firstFull ? (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[14px] text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-100">
                    <span className="size-2.5 rounded-sm bg-red-600" aria-hidden="true" />
                    First full night
                    <b className="text-[15px] font-semibold">{nightLabel(firstFull)}</b>
                  </p>
                ) : null}
                {next ? <NextStep next={next} /> : null}
                <div className="flex flex-wrap gap-2">
                  <QuickLink href="/nights" icon={<CalendarDays className="size-4" />}>Coming nights</QuickLink>
                </div>
                <NightLevelsLink />
              </div>
              <NightsCalendar strip={strip} capacity={data.coming.capacity} levels={levels} />
            </CardContent>
          </Card>
        )}
      </section>

      {/* 3 ── What the team has decided ────────────────────────────── */}
      <section className="space-y-3">
        <SectionHead title="Recent decisions" />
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

      {/* 4 ── The months ahead, as they went last year ──────────────── */}
      <section className="space-y-3">
        <SectionHead
          title="The months ahead, as they went last year"
          sub="Last year's figures for each month: the starting point for its rate, groups and booking limit."
        />
        {!data ? (
          <ChartSkeleton height={260} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.months_ahead.map((m) => {
              const advice = monthAdvice(m);
              const mm = Number(m.month.slice(5, 7));
              const ly = m.last_year;
              const short = MONTH_NAMES[mm - 1].slice(0, 3);
              const rows: { k: string; hint?: string; v: string }[] = [
                { k: "Average rate", v: ly ? formatEuro(ly.adr, { decimals: 2 }) : "—" },
                { k: "Rooms sold", v: ly ? `${ly.occupancy_pct.toFixed(0)}%` : "—" },
                { k: "Full nights", v: `${m.full_nights_last_year} of ${m.days}` },
                { k: "Revenue from groups", v: m.group_pct != null ? `${m.group_pct.toFixed(0)}%` : "—" },
                { k: "Show up", hint: "of bookings held a week ahead", v: `${m.arrive_per_100} of 100` },
              ];
              return (
                <div key={m.month} className="flex flex-col rounded-2xl border bg-card shadow-card">
                  <div className="space-y-2 border-b px-5 py-4">
                    <div>
                      <p className="text-[15px] font-semibold text-foreground">{monthName(m.month)}</p>
                      <p className="text-[12px] text-muted-foreground">Figures from {short} {thisYear - 1}</p>
                    </div>
                    <p className={cn("min-h-[5.5rem] rounded-lg border px-2.5 py-1.5 text-[12.5px] leading-snug", LEVEL_CHIP[advice.level])}>{advice.text}</p>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 border-b bg-muted/30 px-5 py-3">
                    <span className="text-[13px] font-medium text-foreground">Revenue per room</span>
                    <span className="text-[18px] font-semibold tabular-nums text-foreground">{ly ? formatEuro(ly.revpar, { decimals: 2 }) : "—"}</span>
                  </div>
                  <dl className="flex-1 divide-y text-[14px]">
                    {rows.map((r) => (
                      <div key={r.k} className="flex items-center justify-between gap-3 px-5 py-2.5">
                        <dt className="text-foreground/80">
                          {r.k}
                          {r.hint ? <span className="block text-[11px] leading-tight text-muted-foreground">{r.hint}</span> : null}
                        </dt>
                        <dd className="shrink-0 font-medium tabular-nums text-foreground">{r.v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="grid grid-cols-2 gap-2 border-t px-4 py-3 xl:grid-cols-1 2xl:grid-cols-2">
                    {advice.level === "quiet" ? (
                      <QuickLink href="/group-quote" primary className="col-span-2 justify-center xl:col-span-1 2xl:col-span-2" arrow={false}>Quote a group</QuickLink>
                    ) : null}
                    <QuickLink href={`/pricing?month=${mm}`} primary={advice.level === "full"} className="justify-center" arrow={false}>Set rate</QuickLink>
                    <QuickLink href={`/booking-limits?month=${mm}`} primary={advice.level === "busy"} className="justify-center" arrow={false}>Booking limit</QuickLink>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5 ── This year against last year, month by month ───────────── */}
      <section className="space-y-3">
        <SectionHead
          title="Revenue per room by month"
          sub={`${thisYear} beside ${thisYear - 1}. The shaded months are still to come: click one to set its rate.`}
        />
        <Card>
          <CardContent className="space-y-3 pt-5">
            {!data ? (
              <ChartSkeleton height={280} />
            ) : (
              <>
                <RevparYearChart data={data.by_month} thisYear={thisYear} onPickMonth={(m) => router.push(`/pricing?month=${m}`)} />
                {yearReading ? <p className="text-[14px] font-medium text-foreground">{yearReading}</p> : null}
              </>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function QuickLink({ href, icon, children, className, arrow = true, primary = false }: { href: string; icon?: React.ReactNode; children: React.ReactNode; className?: string; arrow?: boolean; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={cn("group inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors", primary ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : "text-foreground hover:border-primary hover:text-primary-ink", className)}
    >
      {icon}
      {children}
      {arrow ? <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /> : null}
    </Link>
  );
}

/** 0 at the quiet line, 1 at the full line: how near a busy night is to full. */
function closeness(rooms: number, capacity: number, l: NightLevels) {
  if (!capacity) return 0;
  const share = (100 * rooms) / capacity;
  return Math.min(1, Math.max(0, (share - l.quiet) / (l.full - l.quiet)));
}

/** The coming nights as a calendar, weeks in rows, coloured by how full. */
function NightsCalendar({
  strip,
  capacity,
  levels,
}: {
  strip: { date: string; level: Level; rooms: number }[];
  capacity: number;
  levels: NightLevels;
}) {
  if (strip.length === 0) return null;
  const first = new Date(`${strip[0].date}T00:00:00`);
  const offset = (first.getDay() + 6) % 7; // Monday first
  const mon = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { month: "short" });
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[12px] font-medium text-muted-foreground">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1.5">
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad${i}`} />
        ))}
        {strip.map((n, i) => {
          const day = Number(n.date.slice(8, 10));
          return (
            <Link
              key={n.date}
              href="/nights"
              aria-label={`${nightLabel(n.date)}: ${n.rooms} of ${capacity} rooms, ${n.level}`}
              title={`${nightLabel(n.date)}: ${n.rooms} of ${capacity} rooms`}
              style={n.level === "busy" ? { backgroundColor: `rgba(251, 191, 36, ${0.18 + 0.5 * closeness(n.rooms, capacity, levels)})` } : undefined}
              className={cn("flex h-10 flex-col items-center justify-center rounded-md text-[13px] font-semibold leading-none tabular-nums transition-colors", LEVEL_CELL[n.level], n.level === "busy" && "bg-transparent hover:bg-transparent hover:brightness-95 dark:bg-transparent")}
            >
              {i === 0 || day === 1 ? <span className="mb-0.5 text-[9px] font-medium uppercase tracking-wide opacity-80">{mon(n.date)}</span> : null}
              {day}
            </Link>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
        {(["full", "busy", "quiet"] as Level[]).map((l) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-sm", LEVEL_DOT[l])} aria-hidden="true" />
            {l === "full" ? "Full" : l === "busy" ? "Busy" : "Quiet"}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[12px] text-muted-foreground">The darker the amber, the nearer to full.</p>
    </div>
  );
}
