/**
 * Number and date formatters shared across pages.
 */

export function formatNumber(
  value: number | null | undefined,
  decimals = 0,
): string {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

interface EuroOptions {
  decimals?: 0 | 1 | 2;
  compact?: boolean;
  signed?: boolean;
}

export function formatEuro(
  value: number | null | undefined,
  options: EuroOptions = {},
): string {
  const { decimals = 0, compact = false, signed = false } = options;
  if (value == null || Number.isNaN(value)) return "—";
  const formatter = new Intl.NumberFormat("en", {
    style: "currency",
    currency: "EUR",
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: compact ? 0 : decimals,
    maximumFractionDigits: compact ? 1 : decimals,
    signDisplay: signed ? "always" : "auto",
  });
  return formatter.format(value);
}

export function formatPercent(
  value: number | null | undefined,
  decimals = 1,
): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toFixed(decimals)}%`;
}

export function formatSignedEuro(value: number | null | undefined): string {
  return formatEuro(value, { signed: true });
}

function parseIsoDate(iso: string): Date | null {
  const datePart = iso.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const d = new Date(`${datePart}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Parse warehouse date strings, which may arrive either as plain ISO dates
 * ("2015-07-01") or pandas timestamps ("2015-07-01 00:00:00").
 */
export function isoToDate(iso: string): Date | null {
  return parseIsoDate(iso);
}

const dateFmt = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const dateShortFmt = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
});

/** "2016-08-15" -> "Aug 15, 2016" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = parseIsoDate(iso);
  return d ? dateFmt.format(d) : iso;
}

/** "2016-08-15" -> "Aug 15" */
export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = parseIsoDate(iso);
  return d ? dateShortFmt.format(d) : iso;
}

/** "2015-07" -> "Jul 2015" */
export function formatMonth(month: string | null | undefined): string {
  if (!month) return "—";
  const d = parseIsoDate(`${month}-01`);
  return d
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        year: "numeric",
      }).format(d)
    : month;
}

/** Backend timestamps look like "2026-11-27 23:26:11.582146". */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const normalised = value.replace(" ", "T").slice(0, 19);
  const d = new Date(normalised);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Readable labels for model method ids (M1 backtest columns, forecast badges). */
export function methodLabel(method: string | null | undefined): string {
  switch (method) {
    case "holt_winters":
      return "Seasonal pattern";
    case "snaive7":
      return "Repeat last week";
    case "yoy_snaive364":
      return "Same week last year";
    case "auto":
      return "Best method";
    default:
      return method ?? "—";
  }
}

/**
 * User-facing task names for internal model ids. The app speaks in tasks
 * ("Group decision"), never in model codes ("M2") — the codes stay in the
 * API and the scenario log where they belong.
 */
export const MODEL_TASK: Record<string, string> = {
  M1: "Demand forecast",
  M2: "Group decision",
  M3: "Allocation",
  M4: "Overbooking",
  M5: "Pricing",
};

export function modelTask(modelId: string | null | undefined): string {
  return (modelId && MODEL_TASK[modelId]) || modelId || "—";
}

const MODEL_CODE_TASK: Record<string, string> = {
  M1: "demand forecast",
  M2: "group decision",
  M3: "allocation",
  M4: "overbooking",
  M5: "pricing",
};

/**
 * Registry text arrives with internal model codes and ASCII double hyphens.
 * Present it in the product's task language instead.
 */
export function tidyModelText(text: string): string {
  return text
    .replace(/\bM1\/M2\b/g, "demand forecast and group decision")
    .replace(/\bM[1-5]\b/g, (code) => MODEL_CODE_TASK[code] ?? code)
    .replace(/\bEUR\s?([\d.,]+)/g, "€$1")
    .replace(/\s*--\s*/g, " — ");
}


/** Hotel name as staff call it: "Resort Hotel · Algarve". */
export function hotelLabel(h: { name: string; city?: string }): string {
  const base = h.name.replace(/\s*\(.*\)\s*$/, "");
  return h.city ? `${base} · ${h.city}` : base;
}

/** Short hotel name for narrow screens: "Resort", "City". */
export function hotelShort(h: { name: string }): string {
  return h.name.replace(/\s*\(.*\)\s*$/, "").replace(/\s*Hotel$/i, "");
}

const SEGMENT_NAMES: Record<string, string> = {
  Complementary: "Complimentary",
  "Online TA": "Online travel agents",
  "Offline TA/TO": "Travel agents & tour operators",
  Direct: "Direct",
  Groups: "Groups",
  Corporate: "Corporate",
  Aviation: "Airline crews",
  Other: "Other",
};

export function segmentLabel(s: string): string {
  return SEGMENT_NAMES[s] ?? s;
}
