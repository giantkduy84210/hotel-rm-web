"use client";

import { segmentLabel } from "@/lib/format";

import { useEffect, useState } from "react";
import { fetchOlapRollup } from "@/lib/api";
import type { OlapMeasure, RollupLevel, RollupResponse } from "@/lib/types";
import {
  formatMeasureValue,
  formatPeriod,
  olapMeasureLabel,
} from "@/lib/olap";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, TableSkeleton } from "@/components/loading";
import { OlapRollupChart } from "@/components/charts/olap-rollup-chart";
import { MultiToggleGroup, ToggleGroup } from "@/components/olap/toggle-group";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

/* Short tab labels; the chart and table keep the full measure name. */
const MEASURE_TABS: readonly { value: OlapMeasure; label: string }[] = [
  { value: "revenue", label: "Revenue" },
  { value: "nights", label: "Rooms sold" },
  { value: "adr", label: "Average rate" },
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
  /* null = all values selected (default); [] = none. */
  const [selectedSegments, setSelectedSegments] = useState<string[] | null>(
    null,
  );
  const [selectedTypes, setSelectedTypes] = useState<string[] | null>(null);
  const [data, setData] = useState<RollupResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // bar and table row light each other up
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchOlapRollup(
          hotel,
          level,
          measure,
          selectedSegments,
          selectedTypes,
        );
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
  }, [hotel, level, measure, selectedSegments, selectedTypes, hydrated]);

  const rows = data?.rows ?? [];
  const total =
    measure === "adr"
      ? null
      : rows.reduce((acc, row) => acc + (row.value ?? 0), 0);
  const segments = data?.available_segments ?? [];
  const roomTypes = data?.available_room_types ?? [];

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[324px_minmax(0,1fr)]">
      {/* ── Controls (left, stays in view while scrolling) ───────── */}
      <Card className="xl:sticky xl:top-20">
        <CardContent className="space-y-5">
          <div className="grid gap-5">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">
                Show by
              </Label>
              <ToggleGroup
                ariaLabel="Aggregation level"
                options={LEVELS}
                value={level}
                onChange={setLevel}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Show</Label>
              <ToggleGroup
                ariaLabel="Show"
                options={MEASURE_TABS}
                value={measure}
                onChange={setMeasure}
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs text-muted-foreground">Segment</Label>
              <FilterActions
                onAll={() => setSelectedSegments(null)}
                onNone={() => setSelectedSegments([])}
              />
            </div>
            <MultiToggleGroup
              ariaLabel="Segments"
              options={segments.map((s) => ({ value: s, label: segmentLabel(s) }))}
              values={selectedSegments ?? segments}
              onChange={setSelectedSegments}
            />
          </div>

          <div className="space-y-2.5 border-t pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs text-muted-foreground">Room type</Label>
              <FilterActions
                onAll={() => setSelectedTypes(null)}
                onNone={() => setSelectedTypes([])}
              />
            </div>
            <MultiToggleGroup
              ariaLabel="Room types"
              options={roomTypes.map((t) => ({
                value: t,
                label: `Type ${t}`,
              }))}
              values={selectedTypes ?? roomTypes}
              onChange={setSelectedTypes}
            />
          </div>
        </CardContent>
      </Card>

      <div className="min-w-0 space-y-4">
      {error ? <ErrorNote message={error} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-baseline gap-2">
            {olapMeasureLabel(measure)} by {level}
            {rows.length > 0 ? (
              <span className="text-[13px] font-normal tabular-nums text-muted-foreground">
                {formatPeriod(rows[0].period)} – {formatPeriod(rows[rows.length - 1].period)}
              </span>
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <ChartSkeleton height={360} />
          ) : rows.length > 0 ? (
            <>
              <OlapRollupChart data={rows} measure={measure} active={active} onActive={setActive} />
              <p className="mt-2 text-xs text-muted-foreground">
                Totals per {PERIOD_LABEL[level].toLowerCase()}; exact figures in the table below.
              </p>
            </>
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              No rows for this filter.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Figures</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <TableSkeleton rows={8} />
          ) : rows.length > 0 ? (
            <div
              className="max-h-96 overflow-y-auto rounded-lg border"
              tabIndex={0}
              role="region"
              aria-label="Figures"
            >
              <Table scrollLabel="Figures">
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
                    <TableRow
                      key={row.period}
                      onMouseEnter={() => setActive(row.period)}
                      onMouseLeave={() => setActive(null)}
                      className={
                        "transition-colors " +
                        (active === row.period ? "bg-primary/10 shadow-[inset_3px_0_0_var(--color-primary)]" : "hover:bg-muted/50")
                      }
                    >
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
              No rows for this filter.
            </p>
          )}
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

function FilterActions({
  onAll,
  onNone,
}: {
  onAll: () => void;
  onNone: () => void;
}) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <button
        type="button"
        onClick={onAll}
        className="font-medium text-primary hover:underline"
      >
        Select all
      </button>
      <span aria-hidden="true" className="text-muted-foreground/40">
        |
      </span>
      <button
        type="button"
        onClick={onNone}
        className="font-medium text-muted-foreground hover:text-foreground hover:underline"
      >
        Deselect all
      </button>
    </div>
  );
}
