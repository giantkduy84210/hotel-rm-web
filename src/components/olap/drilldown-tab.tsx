"use client";

import { useEffect, useState } from "react";
import { fetchOlapDrilldown } from "@/lib/api";
import type { DrilldownResponse } from "@/lib/types";
import { formatEuro, formatMonth, formatNumber, formatPercent } from "@/lib/format";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, TableSkeleton } from "@/components/loading";
import { OlapDrilldownChart } from "@/components/charts/olap-drilldown-chart";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardAction,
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
    <div className="space-y-4">
      {error ? <ErrorNote message={error} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>
            Revenue by market segment
            {selectedMonth ? ` — ${formatMonth(selectedMonth)}` : ""}
          </CardTitle>
          <CardAction>
            <div className="flex items-center gap-2">
              <Label htmlFor="drill-month" className="text-xs text-muted-foreground">
                Month
              </Label>
              <Select
                value={selectedMonth}
                items={Object.fromEntries(
                  (data?.months ?? []).map((m) => [m, formatMonth(m)]),
                )}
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
          </CardAction>
        </CardHeader>
        <CardContent>
          {loading ? (
            <ChartSkeleton height={340} />
          ) : rows.length > 0 ? (
            <>
              <OlapDrilldownChart data={rows} />
              <p className="mt-2 text-xs text-muted-foreground">
                One month&apos;s realised revenue split by market segment; the
                table below adds room-nights and ADR.
              </p>
            </>
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              No segment revenue for this month.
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
            <TableSkeleton rows={7} />
          ) : rows.length > 0 ? (
            <>
            <Table scrollLabel="Segment revenue result table">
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
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(row.room_nights)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEuro(row.revenue)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEuro(row.adr, { decimals: 2 })}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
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
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(totalNights)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatEuro(totalRevenue)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {blendedAdr != null
                      ? formatEuro(blendedAdr, { decimals: 2 })
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatPercent(100)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
            <p className="mt-3 text-xs text-muted-foreground">
              Share is this segment&apos;s revenue divided by the month&apos;s
              total across all segments.
            </p>
            </>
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
