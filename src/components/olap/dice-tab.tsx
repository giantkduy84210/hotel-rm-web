"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useTheme } from "next-themes";
import { fetchOlapCube, fetchOlapDice } from "@/lib/api";
import type { CubeResponse, DiceCell, DiceResponse } from "@/lib/types";
import { SEASONS } from "@/lib/seasons";
import { useChartTheme } from "@/lib/charts";
import { formatEuro, formatMonth, formatNumber } from "@/lib/format";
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

  /* ── Sub-cube: hotel × season × year (both properties) ────── */
  const [cube, setCube] = useState<CubeResponse | null>(null);
  const [cubeLoading, setCubeLoading] = useState(true);
  const [cubeError, setCubeError] = useState<string | null>(null);
  /* null = nothing touched yet → use every option; [] = user emptied it */
  const [selHotels, setSelHotels] = useState<string[] | null>(null);
  const [selSeasons, setSelSeasons] = useState<string[] | null>(null);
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
  const seasonOptions = useMemo(() => {
    const present = new Set(cube?.rows.map((r) => r.season) ?? []);
    return SEASONS.filter((s) => present.has(s));
  }, [cube]);
  const yearOptions = useMemo(
    () => [...new Set(cube?.rows.map((r) => r.year) ?? [])].sort((a, b) => a - b),
    [cube],
  );

  const activeHotels = selHotels ?? hotelOptions;
  const activeSeasons = selSeasons ?? seasonOptions;
  const activeYears = selYears ?? yearOptions;
  const cubeComplete =
    cube != null &&
    activeHotels.length > 0 &&
    activeSeasons.length > 0 &&
    activeYears.length > 0;

  const filteredCube = useMemo(
    () =>
      (cube?.rows ?? []).filter(
        (r) =>
          activeHotels.includes(r.hotel) &&
          activeSeasons.includes(r.season) &&
          activeYears.includes(r.year),
      ),
    [cube, activeHotels, activeSeasons, activeYears],
  );

  const pivotRows = useMemo(() => {
    const rows: {
      hotel: string;
      season: string;
      values: Record<number, number>;
      total: number;
    }[] = [];
    for (const h of activeHotels) {
      for (const season of seasonOptions.filter((s) => activeSeasons.includes(s))) {
        const values: Record<number, number> = {};
        let total = 0;
        for (const y of activeYears) {
          const nights =
            filteredCube.find(
              (r) => r.hotel === h && r.season === season && r.year === y,
            )?.room_nights ?? 0;
          values[y] = nights;
          total += nights;
        }
        rows.push({ hotel: h, season, values, total });
      }
    }
    return rows;
  }, [activeHotels, activeSeasons, activeYears, filteredCube, seasonOptions]);

  /* ── Cross-tab: room type × month for hotel × season × year ── */
  const [season, setSeason] = useState<string | null>(null);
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
        const result = await fetchOlapDice(
          hotel,
          season ?? undefined,
          year ?? undefined,
        );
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
  }, [hotel, season, year, hydrated]);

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
     primary blue; cells with no revenue stay blank. */
  const heatFrom = dark ? [17, 26, 46] : [255, 255, 255];
  const heatTo = dark
    ? [108, 155, 255]
    : [74, 125, 255];

  const heatStyle = (revenue: number): CSSProperties => {
    if (maxRevenue <= 0 || revenue <= 0) return {};
    const t = revenue / maxRevenue;
    const [fr, fg, fb] = heatFrom;
    const [tr, tg, tb] = heatTo;
    const r = Math.round(fr + (tr - fr) * t);
    const g = Math.round(fg + (tg - fg) * t);
    const b = Math.round(fb + (tb - fb) * t);
    return {
      backgroundColor: `rgb(${r}, ${g}, ${b})`,
    };
  };
  const whiteText = (revenue: number): boolean =>
    maxRevenue > 0 && revenue / maxRevenue > 0.55;

  const selectedSeason = season ?? dice?.season ?? null;
  const selectedYear = year ?? dice?.year ?? null;

  return (
    <div className="space-y-4">
      {/* ── Sub-cube ──────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Sub-cube — hotel × season × year</CardTitle>
          <CardAction>
            <span className="text-xs text-muted-foreground">
              Room-nights (kept bookings)
            </span>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5">
          {cubeError ? <ErrorNote message={cubeError} /> : null}

          <div className="grid gap-5 sm:grid-cols-3">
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
              <Label className="text-xs text-muted-foreground">Seasons</Label>
              <MultiToggleGroup
                ariaLabel="Seasons"
                options={seasonOptions.map((s) => ({ value: s, label: s }))}
                values={activeSeasons}
                onChange={setSelSeasons}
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
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Hotel</TableHead>
                    <TableHead>Season</TableHead>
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
                    <TableRow key={`${row.hotel}-${row.season}`}>
                      <TableCell className="font-medium">{row.hotel}</TableCell>
                      <TableCell>{row.season}</TableCell>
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
            Cross-tab — room type × month (revenue)
            {selectedSeason && selectedYear ? (
              <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                {hotel} · {selectedSeason} {selectedYear}
              </span>
            ) : null}
          </CardTitle>
          <CardAction>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="dice-season" className="text-xs text-muted-foreground">
                  Season
                </Label>
                <Select
                  value={selectedSeason ?? undefined}
                  onValueChange={(v) => setSeason(v ?? null)}
                >
                  <SelectTrigger
                    id="dice-season"
                    className="h-8 w-[120px] font-medium"
                    aria-label="Season"
                  >
                    <SelectValue placeholder="Season" />
                  </SelectTrigger>
                  <SelectContent>
                    {(dice?.available_seasons ?? []).map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="dice-year" className="text-xs text-muted-foreground">
                  Year
                </Label>
                <Select
                  value={
                    selectedYear != null ? String(selectedYear) : undefined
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
                  The deeper the blue, the higher the revenue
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
              <div className="mt-4 overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Room type</TableHead>
                      {dice.months.map((m) => (
                        <TableHead key={m} className="text-right">
                          {formatMonth(m)}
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
                                className="text-right text-muted-foreground/60"
                              >
                                —
                              </TableCell>
                            );
                          }
                          const white = whiteText(cell.revenue);
                          return (
                            <TableCell
                              key={m}
                              style={heatStyle(cell.revenue)}
                              className="text-right align-top tabular-nums"
                              title={`Type ${roomType} · ${formatMonth(m)} · ${formatNumber(cell.room_nights)} kept room-nights · ${formatEuro(cell.revenue)}`}
                            >
                              <span
                                className={cn(
                                  "font-medium",
                                  white &&
                                    (dark
                                      ? "text-[#0b1120]"
                                      : "text-white"),
                                )}
                              >
                                {formatEuro(cell.revenue)}
                              </span>
                              <span
                                className={cn(
                                  "block text-[10px] leading-tight",
                                  white
                                    ? dark
                                      ? "text-[#0b1120]/70"
                                      : "text-white/75"
                                    : "text-muted-foreground",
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
              No data for this hotel × season × year combination.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
