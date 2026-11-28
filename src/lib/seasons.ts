/**
 * Season classification, matching dim_date.Season in the warehouse:
 * High = Jun-Aug, Shoulder = Mar-May + Sep-Oct, Low = Nov-Feb.
 */
export type Season = "High" | "Shoulder" | "Low";

export const SEASONS: Season[] = ["High", "Shoulder", "Low"];

export function seasonOfDate(isoDate: string): Season {
  const month = Number(isoDate.slice(5, 7));
  if (month >= 6 && month <= 8) return "High";
  if (month === 11 || month === 12 || month <= 2) return "Low";
  return "Shoulder";
}

/** Sort rows carrying a `season` field into the canonical High, Shoulder, Low order. */
export function bySeasonOrder<T extends { season: string }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      SEASONS.indexOf(a.season as Season) - SEASONS.indexOf(b.season as Season),
  );
}

/** Room types available in the warehouse (M3 offers). */
export const ROOM_TYPES = ["A", "B", "C", "D", "E", "F", "G", "H", "L"] as const;
