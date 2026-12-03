"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { fetchRuns } from "@/lib/api";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

const MODEL_FILTERS = [
  { value: "all", label: "All tasks" },
  { value: "M1", label: "Demand forecast" },
  { value: "M2", label: "Group decision" },
  { value: "M3", label: "Allocation" },
  { value: "M4", label: "Overbooking" },
  { value: "M5", label: "Pricing" },
];

const HEADLINE_LABELS: Record<string, string> = {
  M1: "Total room-nights",
  M2: "Expected revenue change",
  M3: "Window revenue",
  M4: "Booking limit",
  M5: "Required ADR",
};

/** A recorded month-of-year parameter as a name, e.g. 8 -> "August". */
function monthParamLabel(value: unknown): string {
  return typeof value === "number" ? monthLabel(value) : "—";
}

function summarizeParams(modelId: string, p: Record<string, unknown>): string {
  const hotel = typeof p.hotel === "string" ? p.hotel : "";
  switch (modelId) {
    case "M1":
      return `${hotel} · ${String(p.horizon ?? "?")}-night horizon · ${methodLabel(
        String(p.method ?? "auto"),
      )}`;
    case "M2":
      return `${hotel} · ${formatDate(p.arrival_date as string)} · ${String(
        p.rooms,
      )} rooms × ${String(p.nights)} nights @ ${formatEuro(Number(p.rate))}`;
    case "M3": {
      const offers = Array.isArray(p.offers) ? p.offers.length : 0;
      return `${hotel} · ${formatDate(p.start_date as string)} → ${formatDate(
        p.end_date as string,
      )} · ${offers} offer${offers === 1 ? "" : "s"}`;
    }
    case "M4":
      return `${hotel} · ${monthParamLabel(p.month)} · cut-off ${String(
        p.cutoff ?? 7,
      )} days · walk cost ×${String(p.walk_cost_multiple ?? 1.5)}${
        p.showup_override != null
          ? ` · show-up ${(Number(p.showup_override) * 100).toFixed(1)}%`
          : ""
      }`;
    case "M5":
      return `${hotel} · ${monthParamLabel(p.month)} · sensitivity ${String(
        p.elasticity ?? -0.8,
      )} · uplift +${Math.round(Number(p.target_uplift ?? 0.2) * 100)}%`;
    default:
      return hotel;
  }
}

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
      return `${formatEuro(value, { decimals: 2 })} ADR`;    default:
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
  rate: "Group rate (€)",
  p_L: "Group rate (€)",
  p_H: "Non-group rate (€)",
  mu: "Forecast demand (rooms)",
  sigma: "Forecast swing (rooms)",
  cutoff: "Decision lead (days)",
  walk_cost_multiple: "Walk-cost multiple",
  showup_override: "Show-up override",
  elasticity: "Price sensitivity",
  target_uplift: "Revenue target uplift",
  horizon: "Horizon (nights)",
  method: "Method",
  start_date: "Start date",
  end_date: "End date",
  offers: "Offers",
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

export default function HistoryPage() {
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modelFilter, setModelFilter] = useState("all");
  const [includeTests, setIncludeTests] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchRuns(
          modelFilter === "all" ? undefined : modelFilter,
          50,
          includeTests,
        );
        if (cancelled) return;
        setRuns(data);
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
  }, [modelFilter, includeTests, refreshKey]);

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

  const selectedRuns = useMemo(() => {
    return runs.filter((run, index) => selected.has(runKey(run, index)));
  }, [selected, runs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Run history"
        subtitle={runs.length > 0 ? `latest ${runs.length} runs` : undefined}
        actions={
          <>
            <label className="flex h-9 shrink-0 items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] text-muted-foreground">
              <Checkbox
                checked={includeTests}
                onCheckedChange={(v) => {
                  setIncludeTests(v === true);
                  setSelected(new Set());
                }}
                aria-label="Include test runs"
              />
              Include test runs
            </label>
            <Select
              value={modelFilter}
              items={Object.fromEntries(
                MODEL_FILTERS.map((f) => [f.value, f.label]),
              )}
              onValueChange={(v) => {
                setModelFilter(v ?? "all");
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
          <CardTitle>Scenario runs</CardTitle>
          <CardAction>
            <span className="text-xs text-muted-foreground">
              Select two runs to compare
            </span>
          </CardAction>
        </CardHeader>
        <CardContent>
          {loading ? (
            <TableSkeleton rows={8} />
          ) : !error && runs.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No runs yet. Run a model from Forecast or Decision.
            </p>
          ) : error && runs.length === 0 ? null : (
            <Table scrollLabel="Run history table">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    <span className="sr-only">Compare</span>
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">Run</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead className="hidden md:table-cell">Scenario</TableHead>
                  <TableHead className="hidden lg:table-cell">Parameters</TableHead>
                  <TableHead className="text-right">Headline KPI</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Run at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run, i) => {
                  const key = runKey(run, i);
                  return (
                  <TableRow
                    key={key}
                    className={cn(selected.has(key) && "bg-accent/60")}
                  >
                    <TableCell>
                      <Checkbox
                        aria-label={`Select run ${run.run_id ?? i + 1} for comparison`}
                        checked={selected.has(key)}
                        onCheckedChange={() => toggleSelected(key)}
                      />
                    </TableCell>
                    <TableCell className="hidden text-[12px] text-muted-foreground sm:table-cell">
                      #{run.run_id ?? i + 1}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="cursor-default">
                        {modelTask(run.model_id)}
                      </Badge>
                      <span className="mt-0.5 block text-[11px] tabular-nums text-muted-foreground sm:hidden">
                        #{run.run_id ?? i + 1}
                      </span>
                    </TableCell>
                    <TableCell
                      className={cn(
                        "hidden max-w-[180px] truncate md:table-cell",
                        !run.scenario_name && "text-muted-foreground",
                      )}
                    >
                      {run.scenario_name ?? "—"}
                    </TableCell>
                    <TableCell className="hidden max-w-md truncate text-[12px] text-muted-foreground lg:table-cell">
                      {summarizeParams(run.model_id, run.params)}
                    </TableCell>
                    <TableCell className="text-right text-[13px] font-medium tabular-nums">
                      {formatHeadline(run.model_id, run.headline_kpi)}
                    </TableCell>
                    <TableCell className="hidden text-right text-[12px] text-muted-foreground sm:table-cell">
                      {formatDateTime(run.run_at)}
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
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
                        {run.scenario_name ? (
                          <span className="block text-xs text-muted-foreground">
                            {run.scenario_name}
                          </span>
                        ) : null}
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
                      Headline KPI
                    </th>
                    {selectedRuns.map((run, i) => (
                      <td
                        key={run.run_id ?? `k-${i}`}
                        className="border-l px-4 py-3"
                      >
                        <span className="block text-xs text-muted-foreground">
                          {HEADLINE_LABELS[run.model_id] ?? "Headline KPI"}
                        </span>
                        <span className="mt-1 block text-[19px] font-semibold tracking-tight tabular-nums text-foreground">
                          {formatHeadline(run.model_id, run.headline_kpi)}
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
                        className="border-l px-4 py-2.5 text-xs text-muted-foreground"
                      >
                        {summarizeParams(run.model_id, run.params)}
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
