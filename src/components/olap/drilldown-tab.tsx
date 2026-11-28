"use client";

import { useEffect, useState } from "react";
import { fetchOlapDrilldown } from "@/lib/api";
import type { DrilldownResponse } from "@/lib/types";
import { formatEuro, formatMonth, formatNumber, formatPercent } from "@/lib/format";
import { ErrorNote } from "@/components/error-note";
import { SectionHeading, BlockTitle } from "@/components/section-heading";
import { ChartSkeleton, TableSkeleton } from "@/components/loading";
import { OlapDrilldownChart } from "@/components/charts/olap-drilldown-chart";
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

export function DrilldownTab({ hotel, hydrated }: OlapTabProps) {
  const [month, setMonth] = useState<string | null>(null);
  const [data, setData] = useState<DrilldownResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchOlapDrilldown(hotel, month ?? undefined);
        if (cancelled) return;
        setData(result);
        setLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load drill-down data.",
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, month, hydrated]);

  const rows = data?.rows ?? [];
  const totalRevenue = rows.reduce((acc, row) => acc + row.revenue, 0);
  const totalNights = rows.reduce((acc, row) => acc + row.room_nights, 0);
  const blendedAdr =
    totalNights > 0 ? (totalRevenue / totalNights) : null;
  const selectedMonth = month ?? data?.month ?? null;

  return (
    <div className="space-y-8">
      <SectionHeading
        number="02"
        title="Drill-down — month to market segment"
        description="A monthly total decomposed into the market segments that produced it — pick a month, see who filled the house"
        aside={
          <div className="flex items-center gap-2">
            <Label htmlFor="drill-month" className="micro-label">
              Month
            </Label>
            <Select
              value={selectedMonth ?? undefined}
              onValueChange={(v) => setMonth(v ?? null)}
            >
              <SelectTrigger
                id="drill-month"
                className="h-8 w-[150px] font-medium"
                aria-label="Month"
              >
                <SelectValue placeholder="Latest month" />
              </SelectTrigger>
              <SelectContent>
                {(data?.months ?? []).map((m) => (
                  <SelectItem key={m} value={m}>
                    {formatMonth(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />

      {error ? <ErrorNote message={error} /> : null}

      <section>
        <BlockTitle className="mb-1">
          Revenue by market segment
          {selectedMonth ? ` — ${formatMonth(selectedMonth)}` : ""}
        </BlockTitle>
        <p className="mb-4 text-[13px] text-ink-secondary">
          The selector lists every month with bookings on file, most recent
          first; until you choose one, the latest month is shown. Hover a bar for
          the segment&rsquo;s room-nights and ADR alongside its revenue.
        </p>
        {loading ? (
          <ChartSkeleton height={340} />
        ) : rows.length > 0 ? (
          <OlapDrilldownChart data={rows} />
        ) : (
          <p className="py-16 text-center text-[13px] text-ink-secondary">
            No segment revenue for this month — the house stood empty on paper.
          </p>
        )}
      </section>

      <section>
        <BlockTitle className="mb-1">Result table</BlockTitle>
        <p className="mb-4 text-[13px] text-ink-secondary">
          Segment detail for {selectedMonth ? formatMonth(selectedMonth) : "the selected month"}
          {data ? ` · ${hotel}` : ""}, sorted by revenue.
        </p>
        {loading ? (
          <TableSkeleton rows={7} />
        ) : rows.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Market segment</TableHead>
                <TableHead className="text-right">Room-nights</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">ADR</TableHead>
                <TableHead className="text-right">Share of revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.segment}>
                  <TableCell className="font-medium">{row.segment}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatNumber(row.room_nights)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatEuro(row.revenue)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatEuro(row.adr, { decimals: 2 })}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {totalRevenue > 0
                      ? formatPercent((100 * row.revenue) / totalRevenue)
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total ({rows.length} segments)</TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatNumber(totalNights)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatEuro(totalRevenue)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {blendedAdr != null
                    ? formatEuro(blendedAdr, { decimals: 2 })
                    : "—"}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatPercent(100)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        ) : (
          <p className="py-12 text-center text-[13px] text-ink-secondary">
            No rows for this month.
          </p>
        )}
      </section>
    </div>
  );
}
