/**
 * Shared helpers for the OLAP Explorer page — measure labels and
 * period/value formatters used by every tab and chart.
 */
import { formatDate, formatEuro, formatMonth } from "@/lib/format";
import type { OlapMeasure } from "@/lib/types";

/** The three measures every OLAP operation can be read in. */
export const OLAP_MEASURES: { value: OlapMeasure; label: string }[] = [
  { value: "revenue", label: "Realised revenue (EUR)" },
  { value: "nights", label: "Room-nights sold" },
  { value: "adr", label: "ADR (EUR)" },
];

export function olapMeasureLabel(measure: OlapMeasure): string {
  return OLAP_MEASURES.find((m) => m.value === measure)?.label ?? measure;
}

/** "2016-08-15" → "Aug 15, 2016"; "2016-08" → "Aug 2016"; "2016-Q3" → "Q3 2016"; "2016" → "2016". */
export function formatPeriod(period: string | null | undefined): string {
  if (!period) return "—";
  if (/^\d{4}$/.test(period)) return period;
  if (/^\d{4}-\d{2}-\d{2}$/.test(period)) return formatDate(period);
  if (/^\d{4}-\d{2}$/.test(period)) return formatMonth(period);
  const quarter = /^(\d{4})-Q(\d)$/.exec(period);
  if (quarter) return `Q${quarter[2]} ${quarter[1]}`;
  return period;
}

/** Full-precision measure value for tables and tooltips. */
export function formatMeasureValue(
  value: number | null | undefined,
  measure: OlapMeasure,
): string {
  if (value == null || Number.isNaN(value)) return "—";
  if (measure === "nights") {
    return new Intl.NumberFormat("en").format(value);
  }
  return formatEuro(value, { decimals: measure === "adr" ? 2 : 0 });
}

/** Compact measure value for chart axes. */
export function formatMeasureCompact(
  value: number | null | undefined,
  measure: OlapMeasure,
): string {
  if (value == null || Number.isNaN(value)) return "—";
  if (measure === "nights") {
    return new Intl.NumberFormat("en", { notation: "compact" }).format(value);
  }
  return formatEuro(value, { compact: true });
}
