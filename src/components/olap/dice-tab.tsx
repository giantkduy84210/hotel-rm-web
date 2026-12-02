"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useTheme } from "next-themes";
import { fetchOlapCube, fetchOlapDice } from "@/lib/api";
import type { CubeResponse, DiceCell, DiceResponse } from "@/lib/types";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatNumber } from "@/lib/format";
import { MONTHS, monthLabel, monthShortLabel } from "@/lib/months";
import { ErrorNote } from "@/components/error-note";
import { ChartSkeleton, TableSkeleton } from "@/components/loading";
import { OlapCubeChart } from "@/components/charts/olap-cube-chart";
import { OlapDiceChart } from "@/components/charts/olap-dice-chart";
import { MultiToggleGroup } from "@/components/olap/toggle-group";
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
import { cn } from "cn";

interface OlapTabProps {
  hotel: string;
  hydrated: boolean;
}

export function DiceTab({ hotel, hydrated }: OlapTabProps) {
  const chart = useChartTheme();
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "light" ? false : true;

  /* ── Sub-cube: hotel × month × year (both properties) ─────── */
  const [cube, setCube] = useState<CubeResponse | null>(null);
  const [cubeLoading, setCubeLoading] = useState(true);
  const [cubeError, setCubeError] = useState<string | null>(null);
  /* null = nothing touched yet → use every option; [] = user emptied it */
  const [selHotels, setSelHotels] = useState<string[] | null>(null);
  const [selYears, setSelYears] = useState<number[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setCubeLoading(true);
      setCubeError(null);
      try {
        const result = await fetchOlapCube();
        if (cancelled) return;
        setCube(result);
        setCubeLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setCubeError(
          err instanceof Error ? err.message : "Failed to load sub-cube data.",
        );
        setCubeLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const hotelOptions = useMemo(
    () => [...new Set(cube?.rows.map((r) => r.hotel) ?? [])].sort(),
    [cube],
  );
  const yearOptions = useMemo(
    () => [...new Set(cube?.rows.map((r) => r.year) ?? [])].sort((a, b) => a - b),
    [cube],
  );

  const activeHotels = selHotels ?? hotelOptions;
  const activeYears = selYears ?? yearOptions;
  const cubeComplete =
    cube != null && activeHotels.length > 0 && activeYears.length > 0;

  const filteredCube = useMemo(
    () =>
      (cube?.rows ?? []).filter(
        (r) => activeHotels.includes(r.hotel) && activeYears.includes(r.year),
      ),
    [cube, activeHotels, activeYears],
  );

  const pivotRows = useMemo(() => {
    const rows: {
      hotel: string;
      month: number;
      values: Record<number, number>;
      total: number;
    }[] = [];
    for (const h of activeHotels) {
      for (const month of MONTHS.map((m) => m.value)) {
        const values: Record<number, number> = {};
        let total = 0;
        for (const y of activeYears) {
          const nights =
            filteredCube.find(
              (r) => r.hotel === h && r.month === month && r.year === y,
            )?.room_nights ?? 0;
          values[y] = nights;
          total += nights;
        }
        rows.push({ hotel: h, month, values, total });
      }
    }
    return rows;
  }, [activeHotels, activeYears, filteredCube]);

  /* ── Cross-tab: room type × month for hotel × year ────────── */
  const [year, setYear] = useState<number | null>(null);
  const [dice, setDice] = useState<DiceResponse | null>(null);
  const [diceLoading, setDiceLoading] = useState(true);
  const [diceError, setDiceError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setDiceLoading(true);
      setDiceError(null);
      try {
        const result = await fetchOlapDice(hotel, year ?? undefined);
        if (cancelled) return;
        setDice(result);
        setDiceLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setDiceError(
          err instanceof Error ? err.message : "Failed to load dice data.",
        );
        setDiceLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, year, hydrated]);

  const maxRevenue = useMemo(
    () => Math.max(0, ...(dice?.cells.map((c) => c.revenue) ?? [0])),
    [dice],
  );
  const cellMap = useMemo(() => {
    const map = new Map<string, DiceCell>();
    for (const cell of dice?.cells ?? []) {
      map.set(`${cell.room_type}|${cell.month}`, cell);
    }
    return map;
  }, [dice]);

  /* Heat colors: a single-hue blue ramp from the card surface to the
     primary blue; cells with no revenue stay blank. Text ink is chosen from
     the cell's luminance, so the small figures stay readable at every step
     of the ramp (white on the mid-blues fails AA). */
  const heatFrom = dark ? [17, 26, 46] : [255, 255, 255];
  const heatTo = dark
    ? [108, 155, 255]
    : [74, 125, 255];

  const heatRgb = (revenue: number): [number, number, number] | null => {
    if (maxRevenue <= 0 || revenue <= 0) return null;
    const t = revenue / maxRevenue;
    return [
      Math.round(heatFrom[0] + (heatTo[0] - heatFrom[0]) * t),
      Math.round(heatFrom[1] + (heatTo[1] - heatFrom[1]) * t),
      Math.round(heatFrom[2] + (heatTo[2] - heatFrom[2]) * t),
    ];
  };

  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };

  const inkFor = (rgb: [number, number, number]): string => {
    const luminance =
      0.2126 * channel(rgb[0]) +
      0.7152 * channel(rgb[1]) +
      0.0722 * channel(rgb[2]);
    return luminance > 0.22 ? "#0b1120" : "#f8fafc";
  };

  const heatStyle = (revenue: number): CSSProperties => {
    const rgb = heatRgb(revenue);
    return rgb ? { backgroundColor: `rgb(${rgb.join(", ")})` } : {};
  };

  const selectedYear = year ?? dice?.year ?? null;

  return (
    <div className="space-y-4">
      {/* ── Sub-cube ──────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Room-nights by hotel, year and month</CardTitle>
          <CardAction>
            <span className="text-xs text-muted-foreground">
              Room-nights (kept bookings)
            </span>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5">
          {cubeError ? <ErrorNote message={cubeError} /> : null}

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Hotels</Label>
              <MultiToggleGroup
                ariaLabel="Hotels"
                options={hotelOptions.map((h) => ({ value: h, label: h }))}
                values={activeHotels}
                onChange={setSelHotels}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Years</Label>
              <MultiToggleGroup
                ariaLabel="Years"
                options={yearOptions.map((y) => ({
                  value: y,
                  label: String(y),
                }))}
                values={activeYears}
                onChange={setSelYears}
              />
            </div>
          </div>

          {cubeLoading ? (
            <ChartSkeleton height={300} />
          ) : cubeComplete ? (
            <>
              <div className="flex flex-wrap items-center gap-4">
                {activeHotels.map((h, i) => (
                  <span
                    key={h}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground"
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{
                        backgroundColor:
                          chart.series[i % chart.series.length],
                      }}
                    />
                    {h}
                  </span>
                ))}
              </div>
              <OlapCubeChart
                rows={filteredCube}
                hotels={activeHotels}
                years={activeYears}
              />
              <p className="text-xs text-muted-foreground">
                Kept room-nights per month, one panel per year; the table below
                gives the exact values.
              </p>
            </>
          ) : (
            <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              Select at least one value on each dimension.
            </p>
          )}
        </CardContent>
        {cubeComplete && !cubeLoading ? (
          <CardContent>
            <div className="rounded-lg border">
              <Table scrollLabel="Room-nights by hotel and year result table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Hotel</TableHead>
                    <TableHead>Month</TableHead>
                    {[...activeYears]
                      .sort((a, b) => a - b)
                      .map((y) => (
                        <TableHead key={y} className="text-right">
                          {y}
                        </TableHead>
                      ))}
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pivotRows.map((row) => (
                    <TableRow key={`${row.hotel}-${row.month}`}>
                      <TableCell className="font-medium">{row.hotel}</TableCell>
                      <TableCell>{monthLabel(row.month)}</TableCell>
                      {[...activeYears]
                        .sort((a, b) => a - b)
                        .map((y) => (
                          <TableCell
                            key={y}
                            className="text-right tabular-nums"
                          >
                            {formatNumber(row.values[y] ?? 0)}
                          </TableCell>
                        ))}
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatNumber(row.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={2}>All selected</TableCell>
                    {[...activeYears]
                      .sort((a, b) => a - b)
                      .map((y) => (
                        <TableCell key={y} className="text-right tabular-nums">
                          {formatNumber(
                            pivotRows.reduce(
                              (acc, r) => acc + (r.values[y] ?? 0),
                              0,
                            ),
                          )}
                        </TableCell>
                      ))}
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(
                        pivotRows.reduce((acc, r) => acc + r.total, 0),
                      )}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </CardContent>
        ) : null}
      </Card>

      {/* ── Cross-tab ─────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>
            Revenue by room type and month
            {selectedYear != null ? (
              <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                {hotel} · {selectedYear}
              </span>
            ) : null}
          </CardTitle>
          <CardAction>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="dice-year" className="text-xs text-muted-foreground">
                  Year
                </Label>
                <Select
                  value={
                    selectedYear != null ? String(selectedYear) : null
                  }
                  onValueChange={(v) => setYear(v ? Number(v) : null)}
                >
                  <SelectTrigger
                    id="dice-year"
                    className="h-8 w-[100px] font-medium"
                    aria-label="Year"
                  >
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {(dice?.available_years ?? []).map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardAction>
        </CardHeader>
        <CardContent>
          {diceError ? <ErrorNote message={diceError} /> : null}

          {diceLoading ? (
            <>
              <ChartSkeleton height={340} />
              <TableSkeleton rows={8} />
            </>
          ) : dice && dice.months.length > 0 ? (
            <>
              <OlapDiceChart
                cells={dice.cells}
                months={dice.months}
                roomTypes={dice.room_types}
              />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Deeper blue means higher revenue; hover a cell for its kept
                  room-nights.
                </p>
                <span className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
                  <span>€0</span>
                  <span
                    className="h-2.5 w-32 rounded-full"
                    style={{
                      background: `linear-gradient(to right, rgb(${heatFrom.join(",")}), rgb(${heatTo.join(",")}))`,
                    }}
                  />
                  <span>{formatEuro(maxRevenue)}</span>
                </span>
              </div>
              <div
                className="mt-4 overflow-x-auto rounded-lg border"
                tabIndex={0}
                role="region"
                aria-label="Revenue by room type and month result table"
              >
                <Table scrollLabel="Revenue by room type and month table columns">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Room type</TableHead>
                      {dice.months.map((m) => (
                        <TableHead key={m} className="text-right">
                          {monthShortLabel(m)}
                        </TableHead>
                      ))}
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dice.room_types.map((roomType) => (
                      <TableRow key={roomType}>
                        <TableCell className="font-medium">
                          Type {roomType}
                        </TableCell>
                        {dice.months.map((m) => {
                          const cell = cellMap.get(`${roomType}|${m}`);
                          if (!cell) {
                            return (
                              <TableCell
                                key={m}
                                className="text-right text-muted-foreground"
                              >
                                —
                              </TableCell>
                            );
                          }
                          const rgb = heatRgb(cell.revenue);
                          const ink = rgb ? inkFor(rgb) : undefined;
                          return (
                            <TableCell
                              key={m}
                              style={heatStyle(cell.revenue)}
                              className="text-right align-top tabular-nums"
                              title={`Type ${roomType} · ${monthLabel(m)} · ${formatNumber(cell.room_nights)} kept room-nights · ${formatEuro(cell.revenue)}`}
                            >
                              <span
                                style={{ color: ink }}
                                className={cn(
                                  "font-medium",
                                  !ink && "text-foreground",
                                )}
                              >
                                {formatEuro(cell.revenue)}
                              </span>
                              <span
                                style={{ color: ink }}
                                className={cn(
                                  "block text-[10px] leading-tight",
                                  !ink && "text-muted-foreground",
                                )}
                              >
                                {formatNumber(cell.room_nights)} nights
                              </span>
                            </TableCell>
                          );
                        })}
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatEuro(dice.row_totals[roomType] ?? 0)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell>Total</TableCell>
                      {dice.months.map((m) => (
                        <TableCell
                          key={m}
                          className="text-right font-medium tabular-nums"
                        >
                          {formatEuro(dice.col_totals[m] ?? 0)}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatEuro(dice.grand_total)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No data for this hotel × year combination.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
