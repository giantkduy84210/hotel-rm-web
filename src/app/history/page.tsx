"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, X } from "lucide-react";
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
  { value: "all", label: "All models" },
  { value: "M1", label: "M1 — Demand Forecasting" },
  { value: "M2", label: "M2 — Littlewood Group Decision" },
  { value: "M3", label: "M3 — Allocation by LP" },
  { value: "M4", label: "M4 — Overbooking" },
  { value: "M5", label: "M5 — Pricing by Goal Seeking" },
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
    return <p className="text-[12px] text-ink-secondary">No parameters recorded.</p>;
  }
  return (
    <dl className="space-y-1">
      {entries.map(([key, value]) => (
        <div key={key} className="flex justify-between gap-4 text-[12px]">
          <dt className="font-mono text-ink-muted">{key}</dt>
          <dd className="text-right font-mono font-medium tabular-nums text-ink">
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
    <div className="space-y-12">
      {/* ── Document header ─────────────────────────────────────── */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold tracking-tight text-ink">
            Run history
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-secondary">
            Every model execution is logged with its parameters and headline
            KPI — the memory of every what-if.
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
      </header>

      {error ? <ErrorNote message={error} /> : null}

      {/* ── The run ledger ──────────────────────────────────────── */}
      <section>
        <p className="micro-label mb-3 border-t border-hairline-strong pt-3">
          Scenario runs {runs.length > 0 ? `— ${runs.length} on file` : ""}
        </p>
        {loading ? (
          <TableSkeleton rows={8} />
        ) : runs.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-ink-secondary">
            The ledger is blank — run a model from the Forecast or What-if pages
            and it will appear here.
          </p>
        ) : (
          <Table>
            <TableHeader className="sticky top-12 z-10 bg-background">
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
                  className={cn(selected.has(i) && "bg-surface-alt")}
                >
                  <TableCell>
                    <Checkbox
                      aria-label={`Select run ${i + 1} for comparison`}
                      checked={selected.has(i)}
                      onCheckedChange={() => toggleSelected(i)}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-[12px] text-ink-secondary">
                    #{run.run_id ?? i + 1}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="cursor-default">
                      {run.model_id}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className={cn(
                      "hidden max-w-[180px] truncate md:table-cell",
                      !run.scenario_name && "text-ink-muted",
                    )}
                  >
                    {run.scenario_name ?? "—"}
                  </TableCell>
                  <TableCell className="hidden max-w-md truncate font-mono text-[12px] text-ink-secondary lg:table-cell">
                    {summarizeParams(run.model_id, run.params)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-[13px] font-medium tabular-nums">
                    {formatHeadline(run.model_id, run.headline_kpi)}
                  </TableCell>
                  <TableCell className="hidden text-right font-mono text-[11.5px] text-ink-secondary sm:table-cell">
                    {formatDateTime(run.run_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {/* ── Split comparison ────────────────────────────────────── */}
      {selectedRuns.length >= 2 ? (
        <section>
          <div className="flex items-center justify-between gap-4 border-b border-hairline pb-3">
            <h2 className="font-display text-[20px] font-semibold tracking-tight text-ink">
              Side-by-side comparison
            </h2>
            <div className="flex items-center gap-3">
              <span className="text-[12px] text-ink-secondary">
                {selectedRuns.length} runs compared on parameters and headline KPI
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
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-hairline">
                  <th className="w-44" aria-label="Field" />
                  {selectedRuns.map((run, i) => (
                    <th
                      key={run.run_id ?? `run-${i}`}
                      className="border-l border-hairline px-4 py-2.5 text-left align-bottom"
                    >
                      <span className="flex items-baseline gap-2">
                        <span className="font-mono text-[11px] text-ink-secondary">
                          #{run.run_id ?? "—"}
                        </span>
                        <Badge variant="default">{run.model_id}</Badge>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-hairline">
                  <th scope="row" className="py-2.5 pr-4 text-left text-[11.5px] font-medium text-ink-secondary">
                    Model
                  </th>
                  {selectedRuns.map((run, i) => (
                    <td
                      key={run.run_id ?? `m-${i}`}
                      className="border-l border-hairline px-4 py-2.5"
                    >
                      {modelLabel(run.model_id)}
                      {run.scenario_name ? (
                        <span className="block text-[12px] text-ink-secondary">
                          {run.scenario_name}
                        </span>
                      ) : null}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-hairline">
                  <th scope="row" className="py-2.5 pr-4 text-left text-[11.5px] font-medium text-ink-secondary">
                    Run at
                  </th>
                  {selectedRuns.map((run, i) => (
                    <td
                      key={run.run_id ?? `t-${i}`}
                      className="border-l border-hairline px-4 py-2.5 font-mono text-[12px] text-ink-secondary"
                    >
                      {formatDateTime(run.run_at)}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-hairline bg-surface-alt/50">
                  <th scope="row" className="py-3 pr-4 text-left text-[11.5px] font-medium text-ink-secondary">
                    Headline KPI
                  </th>
                  {selectedRuns.map((run, i) => (
                    <td
                      key={run.run_id ?? `k-${i}`}
                      className="border-l border-hairline px-4 py-3"
                    >
                      <span className="micro-label block">
                        {HEADLINE_LABELS[run.model_id] ?? "Headline KPI"}
                      </span>
                      <span className="ledger-figure mt-1 block text-[19px] font-medium text-ink">
                        {formatHeadline(run.model_id, run.headline_kpi)}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-hairline">
                  <th scope="row" className="py-2.5 pr-4 text-left text-[11.5px] font-medium text-ink-secondary">
                    Parameters
                  </th>
                  {selectedRuns.map((run, i) => (
                    <td
                      key={run.run_id ?? `p-${i}`}
                      className="border-l border-hairline px-4 py-2.5 font-mono text-[12px] text-ink-secondary"
                    >
                      {summarizeParams(run.model_id, run.params)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="py-2.5 pr-4 text-left text-[11.5px] font-medium align-top text-ink-secondary">
                    Full parameters
                  </th>
                  {selectedRuns.map((run, i) => (
                    <td
                      key={run.run_id ?? `fp-${i}`}
                      className="border-l border-hairline px-4 py-2.5 align-top"
                    >
                      <details className="group">
                        <summary className="cursor-pointer text-[12px] text-brass hover:underline">
                          Show all parameters
                        </summary>
                        <div className="mt-2 border-t border-hairline pt-2">
                          <ParamList params={run.params} />
                        </div>
                      </details>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
