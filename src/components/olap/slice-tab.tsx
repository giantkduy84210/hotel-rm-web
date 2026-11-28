"use client";

import { useEffect, useState } from "react";
import { fetchOlapSlice } from "@/lib/api";
import type { OlapMeasure, SliceResponse } from "@/lib/types";
import {
  OLAP_MEASURES,
  olapMeasureLabel,
} from "@/lib/olap";
import { formatEuro, formatMonth, formatNumber, formatPercent } from "@/lib/format";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading, BlockTitle } from "@/components/section-heading";
import { ChartSkeleton, LedgerSkeleton, TableSkeleton } from "@/components/loading";
import { LedgerCell, LedgerStrip } from "@/components/ledger";
import { OlapSliceChart } from "@/components/charts/olap-slice-chart";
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface OlapTabProps {
  hotel: string;
  hydrated: boolean;
}

export function SliceTab({ hotel, hydrated }: OlapTabProps) {
  const [segment, setSegment] = useState<string | null>(null);
  const [measure, setMeasure] = useState<OlapMeasure>("revenue");
  const [data, setData] = useState<SliceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchOlapSlice(
          hotel,
          segment ?? undefined,
          measure,
        );
        if (cancelled) return;
        setData(result);
        setLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load slice data.",
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, segment, measure, hydrated]);

  const rows = data?.rows ?? [];
  const selectedSegment = segment ?? data?.segment ?? null;
  const sharePct =
    data && data.property_total_nights > 0
      ? (100 * data.slice_total_nights) / data.property_total_nights
      : null;
  const totalNights = rows.reduce((acc, row) => acc + row.room_nights, 0);
  const totalRevenue = rows.reduce((acc, row) => acc + row.revenue, 0);

  return (
    <div className="space-y-8">
      <SectionHeading
        number="03"
        title="Slice — one segment across the calendar"
        description="The fact restricted to a single segment member, against the whole property — how this one channel behaves month after month"
        aside={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="slice-segment" className="micro-label">
                Segment
              </Label>
              <Select
                value={selectedSegment ?? undefined}
                onValueChange={(v) => setSegment(v ?? null)}
              >
                <SelectTrigger
                  id="slice-segment"
                  className="h-8 w-[150px] font-medium"
                  aria-label="Market segment"
                >
                  <SelectValue placeholder="Segment" />
                </SelectTrigger>
                <SelectContent>
                  {(data?.available_segments ?? []).map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="slice-measure" className="micro-label">
                Measure
              </Label>
              <Select
                value={measure}
                onValueChange={(v) => {
                  if (v) setMeasure(v as OlapMeasure);
                }}
              >
                <SelectTrigger
                  id="slice-measure"
                  className="h-8 w-[150px] font-medium"
                  aria-label="Chart measure"
                >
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
          </div>
        }
      />

      {error ? <ErrorNote message={error} /> : null}

      {loading ? (
        <LedgerSkeleton cells={3} />
      ) : data && selectedSegment ? (
        <LedgerStrip cols={3}>
          <LedgerCell
            label={`Room-nights — ${selectedSegment}`}
            value={formatNumber(data.slice_total_nights)}
            dominant
            sub="Kept booking-nights in this slice"
            hint="Total not-cancelled room-nights booked through this market segment, summed over every month on file."
          />
          <LedgerCell
            label={`Revenue — ${selectedSegment}`}
            value={formatEuro(data.slice_total_revenue)}
            sub="Realised revenue in this slice"
            hint="Total realised revenue from this market segment across the whole analysis window."
            sparkline={rows.map((r) => r.revenue)}
          />
          <LedgerCell
            label="Share of property room-nights"
            value={sharePct != null ? formatPercent(sharePct) : "—"}
            sub={`vs ${formatNumber(data.property_total_nights)} kept nights at ${hotel}`}
            hint="How much of the property's total kept room-nights this single segment accounts for — the slice against the whole cube."
          />
        </LedgerStrip>
      ) : null}

      <section>
        <BlockTitle className="mb-1">
          {olapMeasureLabel(measure)} — {selectedSegment ?? "segment"}
        </BlockTitle>
        <p className="mb-4 text-[13px] text-ink-secondary">
          Monthly trend of the selected measure for this segment; hover any
          point for the full month picture (nights, revenue and ADR).
        </p>
        {loading ? (
          <ChartSkeleton height={320} />
        ) : rows.length > 0 ? (
          <OlapSliceChart data={rows} measure={measure} />
        ) : (
          <p className="py-16 text-center text-[13px] text-ink-secondary">
            No monthly ledger for this segment.
          </p>
        )}
      </section>

      <section>
        <BlockTitle className="mb-1">Result table</BlockTitle>
        <p className="mb-4 text-[13px] text-ink-secondary">
          Month-by-month figures for{" "}
          {selectedSegment ? `the ${selectedSegment} slice` : "this slice"}
          {data ? ` at ${hotel}` : ""}.
        </p>
        {loading ? (
          <TableSkeleton rows={9} />
        ) : rows.length > 0 ? (
          <div className="max-h-96 overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Room-nights</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                  <TableHead className="text-right">ADR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.month}>
                    <TableCell className="font-medium">
                      {formatMonth(row.month)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatNumber(row.room_nights)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatEuro(row.revenue)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatEuro(row.adr, { decimals: 2 })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatNumber(totalNights)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatEuro(totalRevenue)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {totalNights > 0
                      ? formatEuro(totalRevenue / totalNights, {
                          decimals: 2,
                        })
                      : "—"}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        ) : (
          <p className="py-12 text-center text-[13px] text-ink-secondary">
            No rows for this segment.
          </p>
        )}
      </section>
    </div>
  );
}
