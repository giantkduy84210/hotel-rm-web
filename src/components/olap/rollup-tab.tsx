"use client";

import { useEffect, useState } from "react";
import { fetchOlapRollup } from "@/lib/api";
import type { OlapMeasure, RollupLevel, RollupResponse } from "@/lib/types";
import {
  OLAP_MEASURES,
  formatMeasureValue,
  formatPeriod,
  olapMeasureLabel,
} from "@/lib/olap";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, TableSkeleton } from "@/components/loading";
import { OlapRollupChart } from "@/components/charts/olap-rollup-chart";
import { ToggleGroup } from "@/components/olap/toggle-group";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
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
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const LEVELS: readonly { value: RollupLevel; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
  { value: "year", label: "Year" },
];

const PERIOD_LABEL: Record<RollupLevel, string> = {
  day: "Day",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
};

interface OlapTabProps {
  hotel: string;
  hydrated: boolean;
}

export function RollupTab({ hotel, hydrated }: OlapTabProps) {
  const [level, setLevel] = useState<RollupLevel>("month");
  const [measure, setMeasure] = useState<OlapMeasure>("revenue");
  const [data, setData] = useState<RollupResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchOlapRollup(hotel, level, measure);
        if (cancelled) return;
        setData(result);
        setLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load roll-up data.",
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, level, measure, hydrated]);

  const rows = data?.rows ?? [];
  const total =
    measure === "adr"
      ? null
      : rows.reduce((acc, row) => acc + (row.value ?? 0), 0);

  return (
    <div className="space-y-4">
      {/* ── Controls ─────────────────────────────────────────────── */}
      <Card>
        <CardContent className="grid gap-5 py-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Aggregate by</Label>
            <ToggleGroup
              ariaLabel="Aggregation level"
              options={LEVELS}
              value={level}
              onChange={setLevel}
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Measure</Label>
            <Select
              value={measure}
              items={Object.fromEntries(
                OLAP_MEASURES.map((m) => [m.value, m.label]),
              )}
              onValueChange={(v) => {
                if (v) setMeasure(v as OlapMeasure);
              }}
            >
              <SelectTrigger className="h-9 w-full font-medium" aria-label="Measure">
                <SelectValue placeholder="Measure" />
              </SelectTrigger>
              <SelectContent>
                {OLAP_MEASURES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error ? <ErrorNote message={error} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>
            {olapMeasureLabel(measure)} by {level}
            <span className="ml-2 text-[13px] font-normal text-muted-foreground">
              {hotel}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <ChartSkeleton height={360} />
          ) : rows.length > 0 ? (
            <>
              <OlapRollupChart data={rows} measure={measure} />
              <p className="mt-2 text-xs text-muted-foreground">
                Totals per {PERIOD_LABEL[level].toLowerCase()}; the table below
                gives the exact values.
              </p>
            </>
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              No data yet.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Result table</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <TableSkeleton rows={8} />
          ) : rows.length > 0 ? (
            <div
              className="max-h-96 overflow-y-auto rounded-lg border"
              tabIndex={0}
              role="region"
              aria-label="Roll-up result table"
            >
              <Table scrollLabel="Roll-up result table columns">
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead>{PERIOD_LABEL[level]}</TableHead>
                    <TableHead className="text-right">
                      {olapMeasureLabel(measure)}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.period}>
                      <TableCell className="font-medium">
                        {formatPeriod(row.period)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMeasureValue(row.value, measure)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                {total != null ? (
                  <TableFooter>
                    <TableRow>
                      <TableCell>Total</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMeasureValue(total, measure)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                ) : null}
              </Table>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No rows yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
