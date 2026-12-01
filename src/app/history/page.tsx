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
      return `Booking limit ${formatNumber(value)}`;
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
          <dd className="text-right font-medium tabular-nums text-foreground">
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
  const [includeTests, setIncludeTests] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());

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

  const modelLabel = (modelId: string) => modelTask(modelId);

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
              onValueChange={(v) => {
                setModelFilter(v ?? "all");
                setSelected(new Set());
              }}
            >
              <SelectTrigger className="w-[260px]" aria-label="Filter by model">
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
          ) : runs.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No runs yet. Run a model from Forecast or What-if.
            </p>
          ) : (
            <Table>
              <TableHeader className="sticky top-14 z-10 bg-card">
                <TableRow>
                  <TableHead className="w-8">
                    <span className="sr-only">Compare</span>
                  </TableHead>
                  <TableHead>Run</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead className="hidden md:table-cell">Scenario</TableHead>
                  <TableHead className="hidden lg:table-cell">Parameters</TableHead>
                  <TableHead className="text-right">Headline KPI</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Run at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run, i) => (
                  <TableRow
                    key={run.run_id ?? i}
                    className={cn(selected.has(i) && "bg-accent/60")}
                  >
                    <TableCell>
                      <Checkbox
                        aria-label={`Select run ${i + 1} for comparison`}
                        checked={selected.has(i)}
                        onCheckedChange={() => toggleSelected(i)}
                      />
                    </TableCell>
                    <TableCell className="text-[12px] text-muted-foreground">
                      #{run.run_id ?? i + 1}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="cursor-default">
                        {modelTask(run.model_id)}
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
                ))}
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
            <div className="overflow-x-auto">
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
                        {modelLabel(run.model_id)}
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
                          <summary className="cursor-pointer text-xs text-primary hover:underline">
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
