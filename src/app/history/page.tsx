"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Filter, RefreshCw, X } from "lucide-react";
import { fetchModelCatalog, fetchRuns } from "@/lib/api";
import type { ModelCatalogEntry, RunRecord } from "@/lib/types";
import {
  formatDate,
  formatDateTime,
  formatEuro,
  formatNumber,
  formatSignedEuro,
  methodLabel,
} from "@/lib/format";
import { ErrorNote } from "@/components/error-note";
import { TableSkeleton } from "@/components/loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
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
  { value: "all", label: "All models" },
  { value: "M1", label: "M1 — Demand Forecasting" },
  { value: "M2", label: "M2 — Littlewood Group Decision" },
  { value: "M3", label: "M3 — Allocation by LP" },
  { value: "M4", label: "M4 — Overbooking" },
  { value: "M5", label: "M5 — Pricing by Goal Seeking" },
];

const MODEL_STYLES: Record<string, string> = {
  M1: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  M2: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  M3: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
  M4: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  M5: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
};

const HEADLINE_LABELS: Record<string, string> = {
  M1: "Total room-nights",
  M2: "Expected Δ revenue",
  M3: "Optimal revenue",
  M4: "Booking limit B*",
  M5: "Required ADR",
};

function summarizeParams(modelId: string, p: Record<string, unknown>): string {
  const hotel = typeof p.hotel === "string" ? p.hotel : "";
  switch (modelId) {
    case "M1":
      return `${hotel} · ${String(p.horizon ?? "?")}-day horizon · ${methodLabel(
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
      return `${hotel} · ${String(p.season)} · cut-off ${String(
        p.cutoff ?? 7,
      )}d · walk ×${String(p.walk_cost_multiple ?? 1.5)}${
        p.showup_override != null ? ` · p=${String(p.showup_override)}` : ""
      }`;
    case "M5":
      return `${hotel} · ${String(p.season)} · e=${String(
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
      return `B* = ${formatNumber(value)}`;
    case "M5":
      return `${formatEuro(value, { decimals: 2 })} ADR`;
    default:
      return formatNumber(value);
  }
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
      {entries.map(([key, value]) => (
        <div key={key} className="flex justify-between gap-4 text-xs">
          <dt className="text-muted-foreground">{key}</dt>
          <dd className="text-right font-medium tabular-nums">
            {Array.isArray(value)
              ? `${value.length} items`
              : typeof value === "number"
                ? Number.isInteger(value)
                  ? formatNumber(value)
                  : value.toFixed(2)
                : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function HistoryPage() {
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modelFilter, setModelFilter] = useState("all");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [catalog, setCatalog] = useState<ModelCatalogEntry[]>([]);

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
  }, [modelFilter, refreshKey]);

  useEffect(() => {
    fetchModelCatalog()
      .then(setCatalog)
      .catch(() => setCatalog([]));
  }, []);

  const toggleSelected = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const selectedRuns = useMemo(
    () =>
      Array.from(selected)
        .sort((a, b) => a - b)
        .map((i) => runs[i])
        .filter(Boolean),
    [selected, runs],
  );

  const modelLabel = (modelId: string) =>
    catalog.find((c) => c.model_id === modelId)?.name ?? modelId;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Run history</h1>
          <p className="text-sm text-muted-foreground">
            Every model execution is logged with its parameters and headline KPI —
            the memory of every what-if.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={modelFilter}
            onValueChange={(v) => {
              setModelFilter(v ?? "all");
              setSelected(new Set());
            }}
          >
            <SelectTrigger className="w-[260px]" aria-label="Filter by model">
              <Filter className="size-3.5 text-muted-foreground" />
              <SelectValue placeholder="All models" />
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
        </div>
      </div>

      {error ? <ErrorNote message={error} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Scenario runs {runs.length > 0 ? `(${runs.length})` : ""}
          </CardTitle>
          <CardDescription>
            Select two or more runs to compare them side by side below
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <TableSkeleton rows={8} />
          ) : runs.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No runs recorded yet. Run a model from the Forecast or What-if pages
              and it will appear here.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <span className="sr-only">Compare</span>
                    </TableHead>
                    <TableHead>Run</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="hidden md:table-cell">Scenario</TableHead>
                    <TableHead className="hidden lg:table-cell">Parameters</TableHead>
                    <TableHead>Headline KPI</TableHead>
                    <TableHead className="hidden sm:table-cell">Run at</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run, i) => (
                    <TableRow
                      key={run.run_id ?? i}
                      className={cn(selected.has(i) && "bg-muted/50")}
                    >
                      <TableCell>
                        <Checkbox
                          aria-label={`Select run ${i + 1} for comparison`}
                          checked={selected.has(i)}
                          onCheckedChange={() => toggleSelected(i)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        #{run.run_id ?? i + 1}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={cn("font-mono", MODEL_STYLES[run.model_id] ?? "")}
                        >
                          {run.model_id}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "hidden max-w-[180px] truncate md:table-cell",
                          !run.scenario_name && "text-muted-foreground/60",
                        )}
                      >
                        {run.scenario_name ?? "—"}
                      </TableCell>
                      <TableCell className="hidden max-w-md truncate lg:table-cell">
                        {summarizeParams(run.model_id, run.params)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-medium tabular-nums">
                        {formatHeadline(run.model_id, run.headline_kpi)}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-xs text-muted-foreground sm:table-cell">
                        {formatDateTime(run.run_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedRuns.length >= 2 ? (
        <Card>
          <CardHeader className="gap-4 md:flex-row md:items-start md:justify-between md:space-y-0">
            <div className="space-y-1.5">
              <CardTitle className="flex items-center gap-2 text-base">
                <ArrowLeftRight className="size-4 text-primary" />
                Side-by-side comparison
              </CardTitle>
              <CardDescription>
                {selectedRuns.length} runs compared on parameters and headline KPI
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(new Set())}
            >
              <X className="size-3.5" />
              Clear selection
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {selectedRuns.map((run, i) => (
                <div
                  key={run.run_id ?? `run-${i}`}
                  className="space-y-3 rounded-lg border p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      className={cn("font-mono", MODEL_STYLES[run.model_id] ?? "")}
                    >
                      {run.model_id}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(run.run_at)}
                    </span>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">
                      {HEADLINE_LABELS[run.model_id] ?? "Headline KPI"}
                    </Label>
                    <p className="text-xl font-semibold tabular-nums">
                      {formatHeadline(run.model_id, run.headline_kpi)}
                    </p>
                  </div>
                  <div className="space-y-1 border-t pt-3">
                    <p className="text-xs font-medium">
                      {modelLabel(run.model_id)}
                      {run.scenario_name ? ` · ${run.scenario_name}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {summarizeParams(run.model_id, run.params)}
                    </p>
                  </div>
                  <details className="group">
                    <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                      Full parameters
                    </summary>
                    <div className="mt-2 rounded-md bg-muted/60 p-3">
                      <ParamList params={run.params} />
                    </div>
                  </details>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
