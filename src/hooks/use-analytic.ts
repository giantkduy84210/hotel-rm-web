"use client";

import { useEffect, useState } from "react";

export interface AnalyticState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/**
 * Fetch a per-hotel analytical dataset, mirroring the loading/error handling
 * the dashboard already uses for its main query. The fetcher must be a stable
 * reference (module-level api.ts function) so the effect only re-runs when
 * the hotel selection changes. An optional refreshKey forces a re-fetch
 * (used by the dashboard's Refresh button) without remounting the page.
 */
export function useAnalytic<T>(
  hotel: string,
  hydrated: boolean,
  fetcher: (hotel: string) => Promise<T>,
  refreshKey: number = 0,
): AnalyticState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetcher(hotel);
        if (cancelled) return;
        setData(result);
        setLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load data.",
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hotel, hydrated, fetcher, refreshKey]);

  return { data, loading, error };
}
