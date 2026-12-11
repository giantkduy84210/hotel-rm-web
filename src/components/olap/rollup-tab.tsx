"use client";

import { segmentLabel } from "@/lib/format";

import { useEffect, useMemo, useState } from "react";
import { Info } from "lucide-react";
import { fetchOlapRollup } from "@/lib/api";
import type { OlapMeasure, RollupLevel, RollupResponse, RollupRow } from "@/lib/types";
import {
  formatMeasureValue,
  formatPeriod,
  olapMeasureLabel,
  yearEarlier,
} from "@/lib/olap";
import { formatEuro, formatNumber } from "@/lib/format";
import { NextStep, type Next } from "@/components/next-step";
import { Segmented } from "@/components/decision/kit";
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
  { value: "revpar", label: "Revenue per room" },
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

  /* The reading below always works from months: the last 12 against the 12 before. */
  const [trend, setTrend] = useState<{ revenue: RollupRow[]; nights: RollupRow[] } | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    Promise.all([
      fetchOlapRollup(hotel, "month", "revenue", selectedSegments, selectedTypes),
      fetchOlapRollup(hotel, "month", "nights", selectedSegments, selectedTypes),
    ])
      .then(([r, n]) => live && setTrend({ revenue: r.rows, nights: n.rows }))
      .catch(() => live && setTrend(null));
    return () => {
      live = false;
    };
  }, [hotel, hydrated, selectedSegments, selectedTypes]);

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const before = useMemo(() => new Map(rows.map((r) => [r.period, r.value])), [rows]);
  const withYear = level === "day" || level === "month";
  const total =
    measure === "adr" || measure === "revpar"
      ? null
      : rows.reduce((acc, row) => acc + (row.value ?? 0), 0);
  const segments = data?.available_segments ?? [];
  const roomTypes = data?.available_room_types ?? [];

  /* What the last 12 months say against the 12 before, and what to do about it. */
  const reading: Next | null = (() => {
    if (!trend) return null;
    const rev = trend.revenue.map((r) => r.value ?? 0);
    const nts = trend.nights.map((r) => r.value ?? 0);
    if (rev.length < 24 || nts.length < 24) return null;
    const sum = (a: number[], from: number, to: number) => a.slice(from, to).reduce((x, y) => x + y, 0);
    const n = rev.length;
    const r1 = sum(rev, n - 12, n), r0 = sum(rev, n - 24, n - 12);
    const k1 = sum(nts, n - 12, n), k0 = sum(nts, n - 24, n - 12);
    if (!r0 || !k0 || !k1) return null;
    const rate1 = r1 / k1, rate0 = r0 / k0;
    const pct = (a: number, b: number) => ((a / b - 1) * 100);
    const sg = (v: number) => `${v >= 0 ? "up" : "down"} ${Math.abs(v).toFixed(1)}%`;
    const dRev = pct(r1, r0), dNts = pct(k1, k0), dRate = pct(rate1, rate0);
    const who = selectedSegments == null || selectedSegments.length === segments.length ? "All guests" : selectedSegments.map(segmentLabel).join(" and ");
    const flat = (v: number) => Math.abs(v) < 1;
    const means = flat(dRate) && flat(dNts)
      ? "About the same as the year before."
      : !flat(dRate) && dRate > 0 && !flat(dNts) && dNts > 0
        ? "More rooms sold and at a higher rate."
        : dRate > 0 && dNts < 0
          ? dRev >= 0 ? "Fewer rooms, but the higher rate carries the revenue." : "The higher rate did not make up for the rooms lost."
          : dRate < 0 && dNts > 0
            ? dRev >= 0 ? "More rooms, which makes up for the lower rate." : "More rooms, but not enough to make up for the lower rate."
            : dRate < 0 && dNts < 0
              ? "Fewer rooms at a lower rate."
              : dRate >= 0 ? "Rooms are about the same and the rate is higher." : "Rooms are about the same and the rate is lower.";
    const onlyGroups = selectedSegments != null && selectedSegments.length === 1 && selectedSegments[0] === "Groups";
    return {
      why: `${who}: ${formatEuro(r1, { decimals: 0 })} in the last 12 months, ${sg(dRev)} on the 12 before; ${formatNumber(k1)} rooms sold, ${sg(dNts)}; average rate ${formatEuro(rate1, { decimals: 2 })}, ${sg(dRate)}.`,
      means,
      text: onlyGroups
        ? `Start group quotes from ${formatEuro(rate1, { decimals: 2 })}, what groups have paid on average over the last 12 months.`
        : `Use ${formatEuro(rate1, { decimals: 2 })} as the starting point for a rate goal, and compare with the same month last year.`,
      href: onlyGroups ? "/group-quote" : "/pricing",
      cta: onlyGroups ? "Group quote" : "Rate for a month",
    };
  })();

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
              <Segmented ariaLabel="Show" options={[...MEASURE_TABS]} value={measure} onChange={setMeasure} columns={2} />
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
              onOnly={(v) => setSelectedSegments([v])}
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
              onOnly={(v) => setSelectedTypes([v])}
            />
            <p className="text-[11px] text-muted-foreground">Double-click one to see only it.</p>
          </div>
        </CardContent>
      </Card>

      <div className="min-w-0 space-y-4">
      {error ? <ErrorNote message={error} /> : null}
      {reading ? <NextStep next={reading} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-baseline gap-x-2">
            {olapMeasureLabel(measure)} by {level}
            {rows.length > 0 ? (
              <span className="text-[13px] font-normal tabular-nums text-muted-foreground">
                {formatPeriod(rows[0].period)} – {formatPeriod(rows[rows.length - 1].period)}
              </span>
            ) : null}
            {total != null && rows.length > 0 ? (
              <span className="ml-auto text-[13px] font-normal text-muted-foreground">
                Total <b className="font-semibold tabular-nums text-foreground">{formatMeasureValue(total, measure)}</b>
              </span>
            ) : null}
          </CardTitle>
          {measure === "revpar" ? (
            <p className="flex items-start gap-1.5 text-[12px] text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Revenue divided by all the rooms of the hotel, so with a segment or room type chosen it is that part&apos;s share of the revenue per room.
            </p>
          ) : null}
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
                    {withYear ? <TableHead className="text-right">Against a year ago</TableHead> : null}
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
                      {withYear ? (
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {(() => {
                            const prev = before.get(yearEarlier(row.period) ?? "");
                            if (row.value == null || !prev) return "—";
                            const v = (row.value / prev - 1) * 100;
                            return <span className={v >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}>{v >= 0 ? "+" : "−"}{Math.abs(v).toFixed(1)}%</span>;
                          })()}
                        </TableCell>
                      ) : null}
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
                      {withYear ? <TableCell /> : null}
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
