"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { deleteDecision, fetchComingNights, fetchDecisions, fetchRequests } from "@/lib/api";
import type { ComingNights, GroupRequest, SavedDecision } from "@/lib/types";
import { formatEuro, formatNumber } from "@/lib/format";
import { useAnalytic } from "@/hooks/use-analytic";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useWalkCost } from "@/hooks/use-booking-costs";
import { levelOf, useNightLevels } from "@/hooks/use-night-levels";
import { NextStep, QuickLink, type Next } from "@/components/next-step";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

const LEVEL = {
  full: { label: "Full", className: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-200" },
  busy: { label: "Busy", className: "bg-muted text-muted-foreground" },
  quiet: { label: "Quiet", className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100" },
} as const;

const dayName = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const DAY = 86_400_000;
const at = (iso: string) => new Date(`${iso}T00:00:00`).getTime();

const quoteLink = (r: GroupRequest) =>
  `/group-quote?arrival=${r.arrival}&nights=${r.nights}&rooms=${r.rooms}&rate=${r.rate}`;

function Head({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <h2 className="text-[16px] font-semibold text-foreground">{title}</h2>
      {sub ? <p className="text-[13px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

/** The director of rooms' morning: the nights just ahead, the group requests kept, what was decided. */
export default function TodayPage() {
  const { hotel, hydrated } = useSelectedHotel();
  const { levels } = useNightLevels();
  const walk = useWalkCost();
  const usual = walk.times[1];
  const fetch14 = useCallback((h: string) => fetchComingNights(h, 14, usual), [usual]);
  const { data, error } = useAnalytic<ComingNights>(hotel, hydrated, fetch14);
  const [requests, setRequests] = useState<GroupRequest[] | null>(null);
  const [decisions, setDecisions] = useState<SavedDecision[] | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    fetchRequests(hotel).then((r) => live && setRequests(r.requests)).catch(() => live && setRequests([]));
    fetchDecisions(hotel, 5).then((r) => live && setDecisions(r.decisions)).catch(() => live && setDecisions([]));
    return () => {
      live = false;
    };
  }, [hotel, hydrated]);

  const nights = useMemo(() => data?.nights.slice(0, 3) ?? [], [data]);
  const kept = useMemo(() => [...(requests ?? [])].sort((a, b) => a.arrival.localeCompare(b.arrival)), [requests]);

  const nightsNext: Next | null = (() => {
    if (!data || nights.length === 0) return null;
    const full = nights.filter((n) => levelOf(n.rooms_expected, data.capacity, levels) === "full");
    if (full.length === 0) {
      const top = nights.reduce((a, b) => (b.rooms_expected > a.rooms_expected ? b : a));
      return {
        why: `None of the next ${nights.length} nights is expected to be full; the busiest is ${dayName(top.date)} with ${formatNumber(top.rooms_expected)} of ${formatNumber(data.capacity)} rooms.`,
        means: "Bookings are unlikely to reach a limit.",
        text: "Nothing to close this week. Look further ahead in Coming nights.",
        href: "/nights",
        cta: "Coming nights",
      };
    }
    const top = full.reduce((a, b) => (b.rooms_expected > a.rooms_expected ? b : a));
    return {
      why: `${dayName(top.date)} is expected to be full: ${formatNumber(top.rooms_expected)} of ${formatNumber(data.capacity)} rooms, and the limit is ${formatNumber(top.limit)} bookings.`,
      means: "The bookings may reach the limit, and a guest may have to be moved.",
      text: "Check the bookings against the limit this morning, and line up a nearby hotel for any guest who has to be moved.",
      href: "/nights",
      cta: "Coming nights",
    };
  })();

  const requestsNext: Next = (() => {
    if (requests == null) return { why: "", means: "" };
    if (kept.length === 0) {
      return {
        why: "No group request is kept.",
        means: "A request you keep from Group quote waits here, with its dates, until it is answered.",
        text: "When a group asks for rooms, work out its quote first.",
        href: "/group-quote",
        cta: "Group quote",
      };
    }
    let best: GroupRequest[] = [];
    for (const r of kept) {
      const same = kept.filter((o) => at(o.arrival) >= at(r.arrival) && at(o.arrival) - at(r.arrival) < 7 * DAY);
      if (same.length > best.length) best = same;
    }
    if (best.length >= 2) {
      return {
        why: `${best.length} kept requests ask for rooms in the same week, from ${dayName(best[0].arrival)}.`,
        means: "They compete for the same rooms, so the answer to one changes the answer to the others.",
        text: "Compare them together before you answer any.",
        href: "/groups-week",
        cta: "Compare in Groups this week",
      };
    }
    const first = kept[0];
    return {
      why: `${first.name} arrives soonest, on ${dayName(first.arrival)}: ${formatNumber(first.rooms)} rooms for ${first.nights} ${first.nights === 1 ? "night" : "nights"}.`,
      means: "It is the request with the least time left to answer.",
      text: "Open its quote and see what the group should be asked to pay.",
      href: quoteLink(first),
      cta: `Quote ${first.name}`,
    };
  })();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Today"
        subtitle={data ? `${dayName(data.today)}: the nights just ahead and the group requests you are keeping.` : "The nights just ahead and the group requests you are keeping."}
      />
      {error ? <ErrorNote message={error} /> : null}

      <section className="space-y-3">
        <Head title="The next three nights" sub="Rooms expected, and the number of bookings at which to stop selling." />
        {!data ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {nights.map((n) => {
              const lv = LEVEL[levelOf(n.rooms_expected, data.capacity, levels)];
              return (
                <Link key={n.date} href="/nights" className="rounded-2xl border bg-card p-4 shadow-card transition-colors hover:border-primary">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-semibold text-foreground">{dayName(n.date)}</p>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", lv.className)}>{lv.label}</span>
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(n.rooms_expected)}
                    <span className="ml-1 text-[13px] font-normal text-muted-foreground">of {formatNumber(data.capacity)} rooms</span>
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    Stop at <b className="text-foreground">{formatNumber(n.limit)}</b> bookings
                  </p>
                </Link>
              );
            })}
          </div>
        )}
        {nightsNext ? <NextStep next={nightsNext} /> : null}
      </section>

      <section className="space-y-3">
        <Head title="Group requests kept" sub="Each one opens its quote with the dates, rooms and rate already filled in." />
        {requests == null ? (
          <Skeleton className="h-24 w-full" />
        ) : kept.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-3 text-[14px] text-muted-foreground">Nothing kept yet.</p>
        ) : (
          <div className="divide-y rounded-2xl border bg-card shadow-card">
            {kept.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-foreground">{r.name}</p>
                  <p className="text-[13px] text-muted-foreground">
                    From {dayName(r.arrival)} · {r.nights} {r.nights === 1 ? "night" : "nights"} · {formatNumber(r.rooms)} rooms · offers {formatEuro(r.rate)}
                  </p>
                </div>
                <QuickLink href={quoteLink(r)}>Quote</QuickLink>
              </div>
            ))}
          </div>
        )}
        {requests != null ? <NextStep next={requestsNext} /> : null}
      </section>

      <section className="space-y-3">
        <Head title="Recent decisions" />
        {decisions == null ? null : decisions.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-3 text-[14px] text-muted-foreground">
            Nothing saved yet. Press <b className="text-foreground">Save decision</b> on Groups this week to keep it here.
          </p>
        ) : (
          <div className="divide-y rounded-2xl border bg-card shadow-card">
            {decisions.map((d) => (
              <div key={d.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3">
                <p className="min-w-0 text-[14px] text-foreground">
                  <span className="mr-2 rounded-md bg-muted px-1.5 py-0.5 text-[12px] font-medium text-muted-foreground">{d.screen}</span>
                  {d.summary}
                </p>
                <p className="flex shrink-0 items-center gap-3 text-[12px] text-muted-foreground">
                  <span>
                    {d.saved_by ?? "—"} · {new Date(d.saved_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove decision: ${d.summary}`}
                    onClick={() =>
                      deleteDecision(d.id)
                        .then(() => setDecisions((cur) => cur?.filter((x) => x.id !== d.id) ?? cur))
                        .catch(() => {})
                    }
                    className="font-medium text-primary-ink hover:underline"
                  >
                    Remove
                  </button>
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
