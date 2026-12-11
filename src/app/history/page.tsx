"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import { fetchRuns, type RunQuery } from "@/lib/api";
import type { RunRecord } from "@/lib/types";
import { modelTask } from "@/lib/format";
import {
  formatDate,
  formatDateTime,
  formatEuro,
  formatNumber,
  formatSignedEuro,
  methodLabel,
} from "@/lib/format";
import { monthLabel } from "@/lib/months";
import { PageHeader } from "@/components/page-header";
import { ErrorNote } from "@/components/error-note";
import { TableSkeleton } from "@/components/loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardAction,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "cn";

const MODEL_FILTERS = [
  { value: "all", label: "All tasks" },
  { value: "M1", label: "Demand forecast" },
  { value: "M2", label: "Group quote" },
  { value: "M3", label: "Allocation" },
  { value: "M4", label: "Overbooking" },
  { value: "M5", label: "Pricing" },
];

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "kpi_desc", label: "Headline, high to low" },
  { value: "kpi_asc", label: "Headline, low to high" },
];

const PAGE_SIZES = [25, 50, 100, 200];

const HEADLINE_LABELS: Record<string, string> = {
  M1: "Total room-nights",
  M2: "Expected revenue change",
  M3: "Revenue for the week",
  M4: "Booking limit",
  M5: "Average rate needed",
};

/** A recorded month-of-year parameter as a name, e.g. 8 -> "August". */
function monthParamLabel(value: unknown): string {
  return typeof value === "number" ? monthLabel(value) : "—";
}

/** The recorded inputs as short, readable facts (first one is the hotel). */
function paramFacts(modelId: string, p: Record<string, unknown>): string[] {
  const out: string[] = [];
  if (typeof p.hotel === "string") out.push(p.hotel);
  const n = (v: unknown) => Number(v);
  switch (modelId) {
    case "M1":
      out.push(`${String(p.horizon ?? "?")} nights ahead`);
      out.push(`${methodLabel(String(p.method ?? "auto"))} method`);
      break;
    case "M2":
      out.push(formatDate(p.arrival_date as string));
      out.push(`${String(p.rooms)} rooms × ${String(p.nights)} nights`);
      if (p.rate != null) out.push(`${formatEuro(n(p.rate))} asked`);
      break;
    case "M3": {
      const offers = Array.isArray(p.offers) ? p.offers.length : 0;
      out.push(`${formatDate(p.start_date as string)} – ${formatDate(p.end_date as string)}`);
      out.push(`${offers} group${offers === 1 ? "" : "s"}`);
      break;
    }
    case "M4":
      out.push(`${monthParamLabel(p.month)}${p.year != null ? ` ${String(p.year)}` : ""}`);
      out.push(`decided ${String(p.cutoff ?? 7)} days ahead`);
      out.push(`walk cost ×${String(p.walk_cost_multiple ?? 1.5)}`);
      if (p.showup_override != null)
        out.push(`${(n(p.showup_override) * 100).toFixed(1)}% of bookings arrive (own figure)`);
      break;
    case "M5":
      out.push(`${monthParamLabel(p.month)}${p.year != null ? ` ${String(p.year)}` : ""}`);
      out.push(`target +${Math.round(n(p.target_uplift ?? 0.2) * 100)}%`);
      break;
  }
  return out;
}

function Facts({ modelId, params }: { modelId: string; params: Record<string, unknown> }) {
  const facts = paramFacts(modelId, params);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {facts.map((f, i) => (
        <span
          key={`${f}-${i}`}
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[11.5px] leading-tight",
            i === 0
              ? "bg-primary/10 font-semibold text-primary-ink"
              : "bg-muted text-foreground/80",
          )}
        >
          {f}
        </span>
      ))}
    </div>
  );
}

const HEADLINE_SUB: Record<string, string> = {
  M1: "room-nights forecast",
  M2: "vs keeping the rooms",
  M3: "revenue for the week",
  M4: "bookings to take",
  M5: "needed to hit the target",
};

/** Version 1.1 of the group quote records the lowest rate, not a revenue change. */
const isRateQuote = (modelId: string, version?: string | null) =>
  modelId === "M2" && version != null && version !== "1.0";

function Headline({ modelId, value, version }: { modelId: string; value: number | null; version?: string | null }) {
  if (isRateQuote(modelId, version) && value != null) {
    return (
      <div className="text-right">
        <span className="text-[15px] font-semibold tabular-nums text-foreground">{formatEuro(value, { decimals: 2 })}</span>
        <span className="block text-[11px] text-muted-foreground">lowest rate per room a night</span>
      </div>
    );
  }
  if (value == null) {
    return (
      <div className="text-right">
        <span className="text-[13px] font-medium text-muted-foreground">Not reachable</span>
        <span className="block text-[11px] text-muted-foreground">no price hits the target</span>
      </div>
    );
  }
  const big =
    modelId === "M1" ? formatNumber(value)
    : modelId === "M2" ? formatSignedEuro(value)
    : modelId === "M3" ? formatEuro(value)
    : modelId === "M4" ? formatNumber(value)
    : formatEuro(value, { decimals: 2 });
  const tone =
    modelId === "M2" ? (value >= 0 ? "text-up-ink" : "text-down-ink") : "text-foreground";
  return (
    <div className="text-right">
      <span className={cn("text-[15px] font-semibold tabular-nums", tone)}>{big}</span>
      <span className="block text-[11px] text-muted-foreground">
        {modelId === "M2"
          ? value >= 0
            ? "better than keeping the rooms"
            : "worse than keeping the rooms"
          : HEADLINE_SUB[modelId]}
      </span>
    </div>
  );
}

const MODEL_DOT: Record<string, string> = {
  M1: "bg-sky-500",
  M2: "bg-violet-500",
  M3: "bg-emerald-500",
  M4: "bg-amber-500",
  M5: "bg-rose-500",
};

function formatHeadline(modelId: string, value: number | null): string {
  if (value == null) return "—";
  switch (modelId) {
    case "M1":
      return `${formatNumber(value)} rooms`;
    case "M2":
      return formatSignedEuro(value);
    case "M3":
      return formatEuro(value);
    case "M4":
      return `Booking limit ${formatNumber(value)}`;
    case "M5":
      return `${formatEuro(value, { decimals: 2 })} average rate`;    default:
      return formatNumber(value);
  }
}

/** Plain-language labels for the recorded parameter keys. */
const PARAM_LABELS: Record<string, string> = {
  hotel: "Hotel",
  month: "Month",
  arrival_date: "Arrival date",
  nights: "Nights",
  rooms: "Rooms",
  rate: "Rate the group asked (€)",
  year: "Year",
  extra_spend: "Group extra spend per room (€)",
  service_cost: "Cost of servicing a room (€)",
  pickup_override: "Share of group rooms used (own figure)",
  baseline: "Compared with",
  p_L: "Group rate (€)",
  p_H: "Non-group rate (€)",
  mu: "Forecast demand (rooms)",
  sigma: "Forecast swing (rooms)",
  cutoff: "Days ahead of arrival",
  walk_cost_multiple: "Walk-cost multiple",
  showup_override: "Share of bookings that arrive (own figure)",
  elasticity: "Price sensitivity",
  target_uplift: "Revenue target uplift",
  horizon: "Nights ahead",
  method: "Method",
  start_date: "Start date",
  end_date: "End date",
  offers: "Groups",
};

function formatParamValue(key: string, value: unknown): string {
  if (typeof value === "number") {
    if (key === "month") return monthLabel(value);
    if (key === "target_uplift") return `+${Math.round(value * 100)}%`;
    if (key === "walk_cost_multiple") return `×${value}`;
    if (key === "elasticity") return String(value);
    if (key === "cutoff") return `${value} days`;
    if (key === "rate" || key === "p_L" || key === "p_H") {
      return formatEuro(value, { decimals: 2 });
    }
    return Number.isInteger(value) ? formatNumber(value) : value.toFixed(2);
  }
  if (
    typeof value === "string" &&
    (key === "arrival_date" || key === "start_date" || key === "end_date")
  ) {
    return formatDate(value);
  }
  if (Array.isArray(value)) return `${value.length} items`;
  return String(value);
}

/** M3 records its offers as an array; show the actual rows, not "4 items". */
function OfferTable({ offers }: { offers: unknown[] }) {
  const rows = offers.filter(
    (offer): offer is Record<string, unknown> =>
      offer != null && typeof offer === "object" && !Array.isArray(offer),
  );
  if (rows.length === 0) {
    return <p className="text-xs text-muted-foreground">No offers recorded.</p>;
  }
  const asNumber = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  return (
    <div
      className="mt-1 overflow-x-auto rounded-md border"
      tabIndex={0}
      role="region"
      aria-label="Offers recorded with this run"
    >
      <table className="w-full text-[11px]">
        <thead>
          <tr className="border-b bg-muted/50 text-muted-foreground">
            <th className="px-1.5 py-1 text-left font-medium">Arrival</th>
            <th className="px-1.5 py-1 text-right font-medium">Nights</th>
            <th className="px-1.5 py-1 text-right font-medium">Rooms</th>
            <th className="px-1.5 py-1 text-left font-medium">Type</th>
            <th className="px-1.5 py-1 text-right font-medium">Rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((offer, index) => {
            const nights = asNumber(offer.nights);
            const rooms = asNumber(offer.rooms);
            const rate = asNumber(offer.rate);
            return (
              <tr key={index} className="border-b last:border-0">
                <td className="whitespace-nowrap px-1.5 py-1">
                  {typeof offer.arrival === "string"
                    ? formatDate(offer.arrival)
                    : "—"}
                </td>
                <td className="px-1.5 py-1 text-right tabular-nums">
                  {nights != null ? formatNumber(nights) : "—"}
                </td>
                <td className="px-1.5 py-1 text-right tabular-nums">
                  {rooms != null ? formatNumber(rooms) : "—"}
                </td>
                <td className="px-1.5 py-1">
                  {typeof offer.room_type === "string"
                    ? offer.room_type
                    : "—"}
                </td>
                <td className="px-1.5 py-1 text-right tabular-nums">
                  {rate != null
                    ? formatEuro(rate, { decimals: 2 })
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ParamList({ params }: { params: Record<string, unknown> }) {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== null && v !== undefined && v !== "",
  );
  if (entries.length === 0) {
    return <p className="text-xs text-muted-foreground">No parameters recorded.</p>;
  }
  return (
    <dl className="space-y-1">
      {entries.map(([key, value]) => {
        if (key === "offers" && Array.isArray(value)) {
          return (
            <div key={key} className="space-y-0.5 text-xs">
              <dt className="text-muted-foreground">
                Offers ({value.length})
              </dt>
              <dd>
                <OfferTable offers={value} />
              </dd>
            </div>
          );
        }
        return (
          <div key={key} className="flex justify-between gap-4 text-xs">
            <dt className="text-muted-foreground">{PARAM_LABELS[key] ?? key}</dt>
            <dd className="text-right font-medium tabular-nums text-foreground">
              {formatParamValue(key, value)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Stable selection key. run_id is the database key; the fallback keeps the
    UI usable if an older record arrives without one. */
function runKey(run: RunRecord, index: number): string {
  return run.run_id != null
    ? `run-${run.run_id}`
    : `fallback-${run.model_id}-${run.run_at}-${index}`;
}

function FilterSelect({
  value,
  options,
  onChange,
  label,
  width = "w-[200px]",
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  label: string;
  width?: string;
}) {
  return (
    <Select
      value={value}
      items={Object.fromEntries(options.map((o) => [o.value, o.label]))}
      onValueChange={(v) => onChange(v ?? options[0].value)}
    >
      <SelectTrigger className={width} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Inputs as one quiet line: the hotel first, the rest separated by dots. */
function FactLine({ modelId, params }: { modelId: string; params: Record<string, unknown> }) {
  const [first, ...rest] = paramFacts(modelId, params);
  return (
    <p className="text-[13px] leading-snug text-muted-foreground">
      <b className="font-semibold text-foreground">{first}</b>
      {rest.map((f, i) => (
        <span key={`${f}-${i}`}>
          <span aria-hidden="true" className="mx-1.5 text-muted-foreground/50">
            ·
          </span>
          {f}
        </span>
      ))}
    </p>
  );
}

interface RunGroup {
  key: string;
  run: RunRecord;
  /** Back-to-back runs with exactly the same inputs and result. */
  count: number;
}

/** Fold neighbouring runs that repeat the same question and answer — the
    screens re-run on every edit, so the same call often appears several times. */
function collapse(runs: RunRecord[]): RunGroup[] {
  const out: RunGroup[] = [];
  runs.forEach((run, i) => {
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.run.model_id === run.model_id &&
      prev.run.headline_kpi === run.headline_kpi &&
      JSON.stringify(prev.run.params) === JSON.stringify(run.params)
    ) {
      prev.count += 1;
      return;
    }
    out.push({ key: runKey(run, i), run, count: 1 });
  });
  return out;
}

const DAY = new Intl.DateTimeFormat("en", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function dayLabel(runAt: string): string {
  const d = new Date(runAt.replace(" ", "T").slice(0, 19));
  if (Number.isNaN(d.getTime())) return runAt.slice(0, 10);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 86_400_000);
  const base = DAY.format(d);
  return diff === 0 ? `Today · ${base}` : diff === 1 ? `Yesterday · ${base}` : base;
}

function timeOf(runAt: string): string {
  const d = new Date(runAt.replace(" ", "T").slice(0, 19));
  return Number.isNaN(d.getTime())
    ? runAt
    : new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

export default function HistoryPage() {
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modelFilter, setModelFilter] = useState("all");
  const [sort, setSort] = useState<NonNullable<RunQuery["sort"]>>("newest");
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchRuns({
          modelId: modelFilter === "all" ? undefined : modelFilter,
          limit: pageSize,
          offset: page * pageSize,
          source: "mine",   // runs made from the screens; scripts/tests are not history
          sort,
        });
        if (cancelled) return;
        setRuns(data.runs);
        setTotal(data.total);
        setLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load run history.",
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modelFilter, sort, pageSize, page, refreshKey]);

  /* Coming back to the tab (e.g. after running something on another screen)
     reloads the list, so new runs show without pressing Refresh. */
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") setRefreshKey((k) => k + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  /* Drop selections whose run_id disappeared after a refresh. */
  useEffect(() => {
    if (loading) return;
    const valid = new Set(runs.map((run, index) => runKey(run, index)));
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- reconciliation
       after a server refresh; the next render must not keep dead ids */
    setSelected((prev) => {
      const next = new Set([...prev].filter((key) => valid.has(key)));
      return next.size === prev.size ? prev : next;
    });
  }, [runs, loading]);

  const toggleSelected = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const groups = useMemo(() => collapse(runs), [runs]);
  const byDay = sort === "newest" || sort === "oldest";
  const sections = useMemo(() => {
    if (!byDay) return [{ label: null as string | null, items: groups }];
    const out: { label: string | null; items: RunGroup[] }[] = [];
    for (const g of groups) {
      const label = dayLabel(g.run.run_at);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(g);
      else out.push({ label, items: [g] });
    }
    return out;
  }, [groups, byDay]);

  const selectedRuns = useMemo(() => {
    return runs.filter((run, index) => selected.has(runKey(run, index)));
  }, [selected, runs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Run history"
        subtitle={`Every answer the app has given, with the inputs used: look one up or compare two.${
          total > 0 ? ` ${total.toLocaleString()} so far.` : ""
        }`}
        actions={
          <>
            <Select
              value={modelFilter}
              items={Object.fromEntries(
                MODEL_FILTERS.map((f) => [f.value, f.label]),
              )}
              onValueChange={(v) => {
                setModelFilter(v ?? "all");
                setPage(0);
                setSelected(new Set());
              }}
            >
              <SelectTrigger className="w-[260px]" aria-label="Filter by task">
                <SelectValue placeholder="All tasks" />
              </SelectTrigger>
              <SelectContent>
                {MODEL_FILTERS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              onClick={() => setRefreshKey((k) => k + 1)}
              disabled={loading}
            >
              <RefreshCw className={cn("size-4", loading && "animate-spin")} />
              Refresh
            </Button>
          </>
        }
      />

      {error ? <ErrorNote message={error} /> : null}

      {/* ── The run table ─────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Your runs</CardTitle>
          <CardAction>
            <span className="text-xs text-muted-foreground">
              Select two runs to compare
            </span>
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <FilterSelect
              label="Sort"
              value={sort}
              options={SORTS}
              width="w-[190px]"
              onChange={(v) => {
                setSort(v as typeof sort);
                setPage(0);
                setSelected(new Set());
              }}
            />
            <FilterSelect
              label="Runs per page"
              value={String(pageSize)}
              options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} per page` }))}
              width="w-[140px]"
              onChange={(v) => {
                setPageSize(Number(v));
                setPage(0);
                setSelected(new Set());
              }}
            />
          </div>
          {loading ? (
            <TableSkeleton rows={8} />
          ) : !error && runs.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {modelFilter !== "all"
                ? "No runs for this task yet."
                : "No runs yet. Run a model from Forecast or Decision."}
            </p>
          ) : error && runs.length === 0 ? null : (
            <div className="overflow-hidden rounded-xl border">
              <div className="hidden grid-cols-[28px_150px_170px_minmax(0,1fr)_200px] items-center gap-x-4 border-b bg-muted/40 px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground lg:grid">
                <span aria-hidden="true" />
                <span>{byDay ? "Time" : "Run at"}</span>
                <span>Task</span>
                <span>Inputs</span>
                <span className="text-right">Result</span>
              </div>
              {sections.map((section, si) => (
                <div key={section.label ?? `flat-${si}`}>
                  {section.label ? (
                    <div className="flex items-baseline justify-between gap-3 border-b bg-muted/20 px-4 py-2">
                      <p className="text-[13px] font-semibold text-foreground">{section.label}</p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {section.items.reduce((n, g) => n + g.count, 0)} runs
                      </p>
                    </div>
                  ) : null}
                  {section.items.map((g) => {
                    const run = g.run;
                    const key = g.key;
                    const on = selected.has(key);
                    return (
                      <div
                        key={key}
                        className={cn(
                          "grid grid-cols-[28px_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-b px-4 py-3 transition-colors last:border-b-0 lg:grid-cols-[28px_150px_170px_minmax(0,1fr)_200px]",
                          on ? "bg-primary/[0.06]" : "hover:bg-muted/40",
                        )}
                      >
                        <Checkbox
                          aria-label={`Select run ${run.run_id ?? ""} for comparison`}
                          checked={on}
                          onCheckedChange={() => toggleSelected(key)}
                          className="mt-0.5"
                        />
                        <div className="order-3 col-span-2 col-start-2 flex items-baseline gap-2 lg:order-none lg:col-span-1 lg:col-start-auto">
                          <span className="text-[13px] font-semibold tabular-nums text-foreground">
                            {byDay ? timeOf(run.run_at) : formatDateTime(run.run_at)}
                          </span>
                          <span className="text-[11px] tabular-nums text-muted-foreground">
                            #{run.run_id ?? "—"}
                          </span>
                          {g.count > 1 ? (
                            <span
                              className="rounded-full bg-muted px-1.5 py-px text-[11px] font-medium tabular-nums text-muted-foreground"
                              title={`${g.count} identical runs in a row`}
                            >
                              ×{g.count}
                            </span>
                          ) : null}
                        </div>
                        <div className="order-1 min-w-0 lg:order-none">
                          <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-medium text-foreground">
                            <span
                              className={cn("size-2 rounded-full", MODEL_DOT[run.model_id] ?? "bg-muted-foreground")}
                              aria-hidden="true"
                            />
                            {modelTask(run.model_id)}
                          </span>
                          <div className="mt-1 lg:hidden">
                            <FactLine modelId={run.model_id} params={run.params} />
                          </div>
                        </div>
                        <div className="hidden min-w-0 lg:block">
                          <FactLine modelId={run.model_id} params={run.params} />
                        </div>
                        <div className="order-2 lg:order-none">
                          <Headline modelId={run.model_id} value={run.headline_kpi} version={run.model_version} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
          {total > 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
              <span>
                Showing {(page * pageSize + 1).toLocaleString()}–
                {Math.min(total, (page + 1) * pageSize).toLocaleString()} of{" "}
                {total.toLocaleString()}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 0 || loading}
                  onClick={() => {
                    setPage((p) => p - 1);
                    setSelected(new Set());
                  }}
                >
                  <ChevronLeft className="size-3.5" />
                  Newer
                </Button>
                <span className="px-2 tabular-nums">
                  Page {page + 1} of {Math.max(1, Math.ceil(total / pageSize))}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={(page + 1) * pageSize >= total || loading}
                  onClick={() => {
                    setPage((p) => p + 1);
                    setSelected(new Set());
                  }}
                >
                  Older
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* ── Split comparison ────────────────────────────────────── */}
      {selectedRuns.length >= 2 ? (
        <Card>
          <CardHeader>
            <CardTitle>Side-by-side comparison</CardTitle>
            <CardAction>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">
                  {selectedRuns.length} runs selected
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(new Set())}
                >
                  <X className="size-3.5" />
                  Clear
                </Button>
              </div>
            </CardAction>
          </CardHeader>
          <CardContent>
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Run comparison table"
            >
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b">
                    <th className="w-44" aria-label="Field" />
                    {selectedRuns.map((run, i) => (
                      <th
                        key={run.run_id ?? `run-${i}`}
                        className="border-l px-4 py-2.5 text-left align-bottom"
                      >
                        <span className="flex items-baseline gap-2">
                          <span className="text-xs text-muted-foreground">
                            #{run.run_id ?? "—"}
                          </span>
                          <Badge variant="default">{modelTask(run.model_id)}</Badge>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b">
                    <th scope="row" className="py-2.5 pr-4 text-left text-xs font-medium text-muted-foreground">
                      Model
                    </th>
                    {selectedRuns.map((run, i) => (
                      <td
                        key={run.run_id ?? `m-${i}`}
                        className="border-l px-4 py-2.5"
                      >
                        {modelTask(run.model_id)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b">
                    <th scope="row" className="py-2.5 pr-4 text-left text-xs font-medium text-muted-foreground">
                      Run at
                    </th>
                    {selectedRuns.map((run, i) => (
                      <td
                        key={run.run_id ?? `t-${i}`}
                        className="border-l px-4 py-2.5 text-xs tabular-nums text-muted-foreground"
                      >
                        {formatDateTime(run.run_at)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b bg-muted/60">
                    <th scope="row" className="py-3 pr-4 text-left text-xs font-medium text-muted-foreground">
                      Main result
                    </th>
                    {selectedRuns.map((run, i) => (
                      <td
                        key={run.run_id ?? `k-${i}`}
                        className="border-l px-4 py-3"
                      >
                        <span className="block text-xs text-muted-foreground">
                          {isRateQuote(run.model_id, run.model_version) ? "Lowest rate to quote" : HEADLINE_LABELS[run.model_id] ?? "Main result"}
                        </span>
                        <span className="mt-1 block text-[19px] font-semibold tracking-tight tabular-nums text-foreground">
                          {isRateQuote(run.model_id, run.model_version) && run.headline_kpi != null
                            ? formatEuro(run.headline_kpi, { decimals: 2 })
                            : formatHeadline(run.model_id, run.headline_kpi)}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b">
                    <th scope="row" className="py-2.5 pr-4 text-left text-xs font-medium text-muted-foreground">
                      Parameters
                    </th>
                    {selectedRuns.map((run, i) => (
                      <td
                        key={run.run_id ?? `p-${i}`}
                        className="border-l px-4 py-2.5"
                      >
                        <Facts modelId={run.model_id} params={run.params} />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="py-2.5 pr-4 text-left text-xs font-medium align-top text-muted-foreground">
                      Full parameters
                    </th>
                    {selectedRuns.map((run, i) => (
                      <td
                        key={run.run_id ?? `fp-${i}`}
                        className="border-l px-4 py-2.5 align-top"
                      >
                        <details className="group">
                          <summary className="cursor-pointer text-xs text-primary-ink hover:underline">
                            Show all parameters
                          </summary>
                          <div className="mt-2 border-t pt-2">
                            <ParamList params={run.params} />
                          </div>
                        </details>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
