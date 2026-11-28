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

/* ── Season benchmarks from the warehouse ────────────────────────
 * Live context for the what-if forms: the mean ADR of kept bookings
 * per hotel and season (the model's transient benchmark rate) and the
 * share of on-the-books guests that typically arrive.
 *
 * Recomputed 2026-11 over the canonical analysis window (the same filter
 * every model uses) with the warehouse query the models themselves run:
 *
 *   SELECT h.HotelCode, d.Season, AVG(f.ADR)
 *   FROM fact_room_night f
 *   JOIN dim_hotel h USING (HotelKey)
 *   JOIN dim_date d USING (DateKey)
 *   WHERE f.IsCanceled = 0 AND d.DateKey <= 20170831
 *   GROUP BY 1, 2;
 *
 * Before the window filter the Shoulder values included the September
 * 2017 sliver (H1 74.57, H2 108.62); with it they match the model exactly. */
export interface SeasonBenchmark {
  /** Mean ADR of kept bookings — the season's normal rate. */
  adr: number;
  /** Typical share of booked guests who arrive, in percent. */
  showupPct: number;
}

/** Rooms in each hotel (dim_hotel.CapacityEstimate). */
export const HOTEL_CAPACITY: Record<string, number> = { H1: 187, H2: 226 };

export const SEASON_BENCHMARKS: Record<string, Record<Season, SeasonBenchmark>> = {
  H1: {
    High: { adr: 146.43, showupPct: 97.2 },
    Shoulder: { adr: 73.79, showupPct: 96.2 },
    Low: { adr: 56.53, showupPct: 94.6 },
  },
  H2: {
    High: { adr: 117.69, showupPct: 94.0 },
    Shoulder: { adr: 108.53, showupPct: 93.0 },
    Low: { adr: 87.99, showupPct: 91.2 },
  },
};

/** Benchmark rate and arrivals for a hotel-season, or null if unknown. */
export function seasonBenchmark(
  hotel: string,
  season: Season,
): SeasonBenchmark | null {
  return SEASON_BENCHMARKS[hotel]?.[season] ?? null;
}
