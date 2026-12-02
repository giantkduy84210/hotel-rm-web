/**
 * Calendar-month helpers. Every demand period in the app is a month of year
 * (1 = January … 12 = December); there is no coarser period dimension.
 */

export const MONTHS: { value: number; label: string }[] = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

/** Full English name for a month of year, e.g. 8 -> "August". */
export function monthLabel(month: number): string {
  return MONTHS.find((m) => m.value === month)?.label ?? String(month);
}

/** Compact English name for chart axes and dense table headers, e.g. 8 -> "Aug". */
export function monthShortLabel(month: number): string {
  return monthLabel(month).slice(0, 3);
}

/** "2016-08-15" -> 8 (January = 1). */
export function monthNameOfDate(iso: string): number {
  return Number(iso.slice(5, 7));
}
